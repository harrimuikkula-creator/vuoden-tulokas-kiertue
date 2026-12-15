import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const STORE_NAME = "ticket-notify";
const SUBSCRIBERS_PREFIX = "subscribers:";

let blobStore;
let blobStoreKnown = false;
let fileQueue = Promise.resolve();

function message(error) {
  return error instanceof Error ? error.message : String(error);
}

function filePath() {
  return (
    process.env.TICKET_NOTIFY_DATA_FILE ||
    path.join(process.cwd(), ".data", "ticket-notify.json")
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
  if (process.env.TICKET_NOTIFY_FORCE_FILE === "1") return null;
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
      console.warn("ticket-notify: Netlify Blobs unavailable", message(error));
    }
    return null;
  }
}

async function loadFile() {
  try {
    const parsed = JSON.parse(await readFile(filePath(), "utf8"));
    if (!parsed || typeof parsed !== "object") throw new Error("bad file");
    if (!parsed.subscribers || typeof parsed.subscribers !== "object") {
      parsed.subscribers = {};
    }
    return parsed;
  } catch (error) {
    if (error?.code !== "ENOENT") {
      console.warn("ticket-notify: could not read local store", message(error));
    }
    return { subscribers: {} };
  }
}

async function saveFile(data) {
  const file = filePath();
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(data));
  await rename(tmp, file);
}

/**
 * @typedef {{
 *   showId: string,
 *   city: string,
 *   venue: string,
 *   date: string,
 *   emails: string[],
 *   notifiedTicketUrl: string | null,
 *   updatedAt: string,
 * }} WaitlistRecord
 */

/**
 * @param {string} showId
 * @returns {Promise<WaitlistRecord | null>}
 */
export async function getWaitlist(showId) {
  const key = `${SUBSCRIBERS_PREFIX}${showId}`;
  const store = await openBlobStore();
  if (store) {
    const data = await store.get(key, { type: "json" });
    return data && typeof data === "object" ? data : null;
  }
  return withFileLock(async () => {
    const file = await loadFile();
    return file.subscribers[showId] || null;
  });
}

/**
 * @param {WaitlistRecord} record
 */
export async function saveWaitlist(record) {
  const key = `${SUBSCRIBERS_PREFIX}${record.showId}`;
  const store = await openBlobStore();
  if (store) {
    await store.setJSON(key, record);
    return;
  }
  await withFileLock(async () => {
    const file = await loadFile();
    file.subscribers[record.showId] = record;
    await saveFile(file);
  });
}

/**
 * Add email to a show waitlist. Idempotent for duplicates.
 *
 * @param {{
 *   showId: string,
 *   email: string,
 *   city?: string,
 *   venue?: string,
 *   date?: string,
 * }} input
 * @returns {Promise<{ ok: true, already: boolean }>}
 */
export async function addSubscriber(input) {
  const showId = String(input.showId || "").trim();
  const email = String(input.email || "").trim().toLowerCase();
  const existing = (await getWaitlist(showId)) || {
    showId,
    city: "",
    venue: "",
    date: "",
    emails: [],
    notifiedTicketUrl: null,
    updatedAt: new Date().toISOString(),
  };

  const emails = Array.isArray(existing.emails) ? [...existing.emails] : [];
  const already = emails.includes(email);
  if (!already) emails.push(email);

  const record = {
    showId,
    city: String(input.city || existing.city || "").slice(0, 120),
    venue: String(input.venue || existing.venue || "").slice(0, 120),
    date: String(input.date || existing.date || "").slice(0, 40),
    emails,
    notifiedTicketUrl:
      typeof existing.notifiedTicketUrl === "string"
        ? existing.notifiedTicketUrl
        : null,
    updatedAt: new Date().toISOString(),
  };

  await saveWaitlist(record);
  return { ok: true, already };
}

/**
 * List all waitlists (for dispatch). Prefer blob list; fall back to file.
 * @returns {Promise<WaitlistRecord[]>}
 */
export async function listWaitlists() {
  const store = await openBlobStore();
  if (store) {
    const out = [];
    const { blobs } = await store.list({ prefix: SUBSCRIBERS_PREFIX });
    for (const blob of blobs || []) {
      const data = await store.get(blob.key, { type: "json" });
      if (data && typeof data === "object" && data.showId) out.push(data);
    }
    return out;
  }
  return withFileLock(async () => {
    const file = await loadFile();
    return Object.values(file.subscribers || {});
  });
}
