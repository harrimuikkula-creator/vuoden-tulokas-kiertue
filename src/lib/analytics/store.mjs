import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import {
  buildClickEvent,
  buildPageviewEvent,
  dedupeEvents,
  helsinkiDay,
  isAnalyticsEvent,
  visitorHash,
} from "./engine.mjs";

const STORE_NAME = "site-analytics";
const SALT_KEY = "visitor-salt";

let blobStore;
let blobStoreKnown = false;
let fileQueue = Promise.resolve();

function message(error) {
  return error instanceof Error ? error.message : String(error);
}

function filePath() {
  return (
    process.env.ANALYTICS_DATA_FILE ||
    path.join(process.cwd(), ".data", "analytics.json")
  );
}

function withFileLock(task) {
  const run = fileQueue.then(task, task);
  fileQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function openBlobStore() {
  if (process.env.ANALYTICS_FORCE_FILE === "1") return null;
  if (blobStoreKnown) return blobStore;
  blobStoreKnown = true;
  try {
    const { getStore } = await import("@netlify/blobs");
    const siteID = process.env.SITE_ID || process.env.NETLIFY_SITE_ID;
    const token = process.env.NETLIFY_BLOB_READ_WRITE_TOKEN;
    const options = { name: STORE_NAME, consistency: "strong" };
    if (siteID && token) {
      options.siteID = siteID;
      options.token = token;
    }
    blobStore = getStore(options);
    return blobStore;
  } catch (error) {
    blobStore = null;
    if (error?.name !== "MissingBlobsEnvironmentError") {
      console.warn("analytics: Netlify Blobs unavailable", message(error));
    }
    return null;
  }
}

async function loadFile() {
  try {
    const parsed = JSON.parse(await readFile(filePath(), "utf8"));
    if (!parsed || typeof parsed !== "object") throw new Error("bad analytics file");
    if (!parsed.days || typeof parsed.days !== "object") parsed.days = {};
    if (typeof parsed.salt !== "string") parsed.salt = "";
    return parsed;
  } catch (error) {
    if (error?.code !== "ENOENT") {
      console.warn("analytics: could not read local store", message(error));
    }
    return { salt: "", days: {} };
  }
}

async function saveFile(data) {
  const file = filePath();
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(data));
  await rename(tmp, file);
}

async function fileSalt() {
  return withFileLock(async () => {
    const data = await loadFile();
    if (!data.salt || data.salt.length < 32) {
      data.salt = randomBytes(32).toString("hex");
      await saveFile(data);
    }
    return data.salt;
  });
}

async function recordToFile(event) {
  const day = helsinkiDay(event.ts);
  if (!day) return;
  await withFileLock(async () => {
    const data = await loadFile();
    const rows = Array.isArray(data.days[day]) ? data.days[day] : [];
    if (!rows.some((row) => row?.id === event.id)) rows.push(event);
    data.days[day] = rows;
    await saveFile(data);
  });
}

async function readFileEvents() {
  const data = await loadFile();
  const events = [];
  for (const rows of Object.values(data.days || {})) {
    if (Array.isArray(rows)) events.push(...rows);
  }
  return dedupeEvents(events);
}

export async function getVisitorSalt() {
  const store = await openBlobStore();
  if (!store) return fileSalt();

  try {
    const existing = await store.get(SALT_KEY, {
      type: "text",
      consistency: "strong",
    });
    if (typeof existing === "string" && existing.length >= 32) return existing;

    const created = randomBytes(32).toString("hex");
    const result = await store.set(SALT_KEY, created, { onlyIfNew: true });
    if (result?.modified) return created;

    const again = await store.get(SALT_KEY, {
      type: "text",
      consistency: "strong",
    });
    if (typeof again === "string" && again) return again;
    return created;
  } catch (error) {
    console.warn("analytics: salt read failed", message(error));
    return fileSalt();
  }
}

export async function recordAnalyticsEvent(event) {
  if (!isAnalyticsEvent(event)) return;
  const store = await openBlobStore();
  if (!store) {
    try {
      await recordToFile(event);
    } catch (error) {
      console.warn("analytics: local store failed", message(error));
    }
    return;
  }

  try {
    const day = helsinkiDay(event.ts);
    if (!day) return;
    const written = await store.setJSON(`inbox/${day}/${event.id}`, event, {
      onlyIfNew: true,
    });
    if (!written?.modified) return;
    try {
      await foldDay(store, day);
    } catch (error) {
      console.warn("analytics: fold failed", message(error));
    }
  } catch (error) {
    console.warn("analytics: blob write failed", message(error));
  }
}

async function foldDay(store, day) {
  const listed = await store.list({ prefix: `inbox/${day}/` });
  const keys = (listed?.blobs || []).map((blob) => blob.key).filter(Boolean);
  if (!keys.length) return;

  const incoming = [];
  for (const key of keys) {
    const row = await store.get(key, { type: "json", consistency: "strong" });
    if (isAnalyticsEvent(row)) incoming.push(row);
  }
  if (!incoming.length) return;

  const logKey = `log/${day}`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await store.getWithMetadata(logKey, {
      type: "json",
      consistency: "strong",
    });
    const existing = Array.isArray(current?.data) ? current.data : [];
    const merged = dedupeEvents([...existing, ...incoming]);
    let result;
    if (!current) {
      result = await store.setJSON(logKey, merged, { onlyIfNew: true });
    } else if (current.etag) {
      result = await store.setJSON(logKey, merged, { onlyIfMatch: current.etag });
    } else {
      result = await store.setJSON(logKey, merged);
    }
    if (result?.modified !== false) {
      await Promise.all(
        keys.map((key) =>
          store.delete(key).catch((error) => {
            console.warn("analytics: inbox delete failed", message(error));
          }),
        ),
      );
      return;
    }
  }
}

export async function readAllEvents() {
  const store = await openBlobStore();
  if (!store) return readFileEvents();

  try {
    const inboxList = await store.list({ prefix: "inbox/" });
    const days = new Set();
    for (const blob of inboxList?.blobs || []) {
      const day = String(blob.key || "").split("/")[1];
      if (day) days.add(day);
    }
    for (const day of days) {
      try {
        await foldDay(store, day);
      } catch (error) {
        console.warn("analytics: fold failed", message(error));
      }
    }

    const events = [];
    const logList = await store.list({ prefix: "log/" });
    for (const blob of logList?.blobs || []) {
      const rows = await store.get(blob.key, {
        type: "json",
        consistency: "strong",
      });
      if (Array.isArray(rows)) events.push(...rows);
    }

    const leftover = await store.list({ prefix: "inbox/" });
    for (const blob of leftover?.blobs || []) {
      const row = await store.get(blob.key, {
        type: "json",
        consistency: "strong",
      });
      if (isAnalyticsEvent(row)) events.push(row);
    }
    return dedupeEvents(events);
  } catch (error) {
    console.warn("analytics: blob read failed", message(error));
    return [];
  }
}

function hashParts(input, salt) {
  const headers = input.headers || {};
  return visitorHash(salt, {
    ip: input.ip,
    userAgent: input.userAgent,
    language: headers["accept-language"] || "",
  });
}

export async function storePageview(input = {}) {
  try {
    const draft = buildPageviewEvent({ ...input, salt: "pending" });
    if (!draft) return false;
    const salt = await getVisitorSalt();
    draft.visitor = hashParts(input, salt);
    await recordAnalyticsEvent(draft);
    return true;
  } catch (error) {
    console.warn("analytics: pageview not stored", message(error));
    return false;
  }
}

export async function storeClick(input = {}) {
  try {
    const draft = buildClickEvent({ ...input, salt: "pending" });
    if (!draft) return false;
    const salt = await getVisitorSalt();
    draft.visitor = hashParts(input, salt);
    await recordAnalyticsEvent(draft);
    return true;
  } catch (error) {
    console.warn("analytics: click not stored", message(error));
    return false;
  }
}
