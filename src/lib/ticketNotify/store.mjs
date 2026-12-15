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
 *   email: string,
 *   subscribedAt: string,
 *   notifiedAt: string | null,
 *   ticketUrl: string | null,
 * }} WaitlistLogEntry
 */

/**
 * @typedef {{
 *   showId: string,
 *   city: string,
 *   venue: string,
 *   date: string,
 *   emails: string[],
 *   log: WaitlistLogEntry[],
 *   notifiedTicketUrl: string | null,
 *   updatedAt: string,
 * }} WaitlistRecord
 */

/**
 * Normalize older records that predate the durable `log` field.
 * @param {any} raw
 * @returns {WaitlistRecord | null}
 */
export function normalizeWaitlist(raw) {
  if (!raw || typeof raw !== "object" || !raw.showId) return null;
  const emails = Array.isArray(raw.emails)
    ? raw.emails.map((e) => String(e || "").trim().toLowerCase()).filter(Boolean)
    : [];
  /** @type {WaitlistLogEntry[]} */
  let log = [];
  if (Array.isArray(raw.log)) {
    log = raw.log
      .map((entry) => {
        const email = String(entry?.email || "")
          .trim()
          .toLowerCase();
        if (!email) return null;
        return {
          email,
          subscribedAt: String(entry.subscribedAt || raw.updatedAt || new Date().toISOString()),
          notifiedAt: entry.notifiedAt ? String(entry.notifiedAt) : null,
          ticketUrl: entry.ticketUrl ? String(entry.ticketUrl) : null,
        };
      })
      .filter(Boolean);
  }
  // Backfill log from live emails so nothing is invisible after upgrade.
  for (const email of emails) {
    if (!log.some((entry) => entry.email === email && !entry.notifiedAt)) {
      log.push({
        email,
        subscribedAt: String(raw.updatedAt || new Date().toISOString()),
        notifiedAt: null,
        ticketUrl: null,
      });
    }
  }

  return {
    showId: String(raw.showId),
    city: String(raw.city || "").slice(0, 120),
    venue: String(raw.venue || "").slice(0, 120),
    date: String(raw.date || "").slice(0, 40),
    emails,
    log,
    notifiedTicketUrl:
      typeof raw.notifiedTicketUrl === "string" ? raw.notifiedTicketUrl : null,
    updatedAt: String(raw.updatedAt || new Date().toISOString()),
  };
}

/**
 * @param {string} showId
 * @returns {Promise<WaitlistRecord | null>}
 */
export async function getWaitlist(showId) {
  const key = `${SUBSCRIBERS_PREFIX}${showId}`;
  const store = await openBlobStore();
  if (store) {
    const data = await store.get(key, { type: "json" });
    return normalizeWaitlist(data);
  }
  return withFileLock(async () => {
    const file = await loadFile();
    return normalizeWaitlist(file.subscribers[showId] || null);
  });
}

/**
 * @param {WaitlistRecord} record
 */
export async function saveWaitlist(record) {
  const normalized = normalizeWaitlist(record);
  if (!normalized) throw new Error("Invalid waitlist record");
  const key = `${SUBSCRIBERS_PREFIX}${normalized.showId}`;
  const store = await openBlobStore();
  if (store) {
    await store.setJSON(key, normalized);
    return;
  }
  await withFileLock(async () => {
    const file = await loadFile();
    file.subscribers[normalized.showId] = normalized;
    await saveFile(file);
  });
}

/**
 * Add email to a show waitlist. Idempotent for duplicates.
 * Always appends to durable `log` (backup) on first subscribe.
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
  const now = new Date().toISOString();
  const existing = (await getWaitlist(showId)) || {
    showId,
    city: "",
    venue: "",
    date: "",
    emails: [],
    log: [],
    notifiedTicketUrl: null,
    updatedAt: now,
  };

  const emails = [...existing.emails];
  const already = emails.includes(email);
  if (!already) emails.push(email);

  const log = [...existing.log];
  const hasOpenLog = log.some((entry) => entry.email === email && !entry.notifiedAt);
  if (!already && !hasOpenLog) {
    log.push({
      email,
      subscribedAt: now,
      notifiedAt: null,
      ticketUrl: null,
    });
  }

  await saveWaitlist({
    showId,
    city: String(input.city || existing.city || "").slice(0, 120),
    venue: String(input.venue || existing.venue || "").slice(0, 120),
    date: String(input.date || existing.date || "").slice(0, 40),
    emails,
    log,
    notifiedTicketUrl: existing.notifiedTicketUrl,
    updatedAt: now,
  });
  return { ok: true, already };
}

/**
 * Mark emails as notified in the durable log, keep them for backup.
 *
 * @param {WaitlistRecord} waitlist
 * @param {string[]} emailed
 * @param {string} ticketUrl
 * @returns {WaitlistRecord}
 */
export function markNotifiedInLog(waitlist, emailed, ticketUrl) {
  const now = new Date().toISOString();
  const sent = new Set(
    emailed.map((e) => String(e || "").trim().toLowerCase()).filter(Boolean),
  );
  const log = [...(waitlist.log || [])];

  for (const email of sent) {
    let entry = log.find((row) => row.email === email && !row.notifiedAt);
    if (!entry) {
      entry = {
        email,
        subscribedAt: now,
        notifiedAt: null,
        ticketUrl: null,
      };
      log.push(entry);
    }
    entry.notifiedAt = now;
    entry.ticketUrl = ticketUrl;
  }

  return {
    ...waitlist,
    log,
  };
}

/**
 * List all waitlists (for dispatch + tilastot backup view).
 * @returns {Promise<WaitlistRecord[]>}
 */
export async function listWaitlists() {
  const store = await openBlobStore();
  if (store) {
    const out = [];
    const { blobs } = await store.list({ prefix: SUBSCRIBERS_PREFIX });
    for (const blob of blobs || []) {
      const data = await store.get(blob.key, { type: "json" });
      const normalized = normalizeWaitlist(data);
      if (normalized) out.push(normalized);
    }
    return out.sort(sortWaitlists);
  }
  return withFileLock(async () => {
    const file = await loadFile();
    return Object.values(file.subscribers || {})
      .map((row) => normalizeWaitlist(row))
      .filter(Boolean)
      .sort(sortWaitlists);
  });
}

/**
 * @param {WaitlistRecord} a
 * @param {WaitlistRecord} b
 */
function sortWaitlists(a, b) {
  const dateCmp = String(a.date || "").localeCompare(String(b.date || ""), "fi");
  if (dateCmp) return dateCmp;
  return a.showId.localeCompare(b.showId, "fi");
}
