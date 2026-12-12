import { createHmac, randomBytes } from "node:crypto";

const CLICK_KINDS = new Set(["ticket", "social", "clip", "comedian", "button"]);
const DISCORD_OFF = new Set(["0", "false", "off", "ei", "no"]);
const DEVICE_ORDER = ["puhelin", "tabletti", "tietokone", "tuntematon"];

const HOST_LABELS = [
  [/(^|\.)instagram\.com$/i, "Instagram"],
  [/(^|\.)facebook\.com$/i, "Facebook"],
  [/(^|\.)fb\.com$/i, "Facebook"],
  [/(^|\.)fb\.me$/i, "Facebook"],
  [/(^|\.)tiktok\.com$/i, "TikTok"],
  [/(^|\.)youtube\.com$/i, "YouTube"],
  [/(^|\.)youtu\.be$/i, "YouTube"],
  [/(^|\.)google\.[a-z.]+$/i, "Google"],
  [/(^|\.)googleadservices\.com$/i, "Google"],
  [/(^|\.)t\.co$/i, "X"],
  [/(^|\.)twitter\.com$/i, "X"],
  [/(^|\.)x\.com$/i, "X"],
  [/(^|\.)linkedin\.com$/i, "LinkedIn"],
  [/(^|\.)reddit\.com$/i, "Reddit"],
  [/(^|\.)bing\.com$/i, "Bing"],
  [/(^|\.)duckduckgo\.com$/i, "DuckDuckGo"],
  [/(^|\.)snapchat\.com$/i, "Snapchat"],
];

/**
 * Discord posts stay on when a webhook URL exists.
 * Set DISCORD_NOTIFICATIONS=false (or 0 / off / ei) to silence them.
 */
export function isDiscordMuted() {
  const flag = String(process.env.DISCORD_NOTIFICATIONS || "")
    .trim()
    .toLowerCase();
  return DISCORD_OFF.has(flag);
}

export function discordNotificationsEnabled() {
  if (isDiscordMuted()) return false;
  const url = String(
    process.env.DISCORD_WEBHOOK_URL ||
      process.env.GIG_SYNC_ALERT_WEBHOOK_URL ||
      process.env.VITE_GIG_SYNC_ALERT_WEBHOOK_URL ||
      "",
  ).trim();
  return Boolean(url);
}

export function helsinkiDay(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Helsinki",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function addDays(day, delta) {
  const [year, month, date] = String(day).split("-").map(Number);
  if (!year || !month || !date) return "";
  const utc = new Date(Date.UTC(year, month - 1, date));
  utc.setUTCDate(utc.getUTCDate() + delta);
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizeRangeKey(value) {
  if (value === "30") return "30";
  if (value === "all" || value === "kaikki") return "all";
  return "7";
}

export function formatFinnishDate(day) {
  const [year, month, date] = String(day || "").split("-");
  if (!year || !month || !date) return String(day || "");
  return `${Number(date)}.${Number(month)}.${year}`;
}

export function formatFinnishTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("fi-FI", {
    timeZone: "Europe/Helsinki",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function newEventId() {
  return randomBytes(8).toString("hex");
}

/**
 * Rough visitor id. HMAC of IP + browser, truncated. The raw IP is never stored.
 * Same browser and network keep one id; the value cannot be reversed from the dashboard.
 */
export function visitorHash(salt, { ip = "", userAgent = "", language = "" } = {}) {
  const material = [
    String(ip || "").trim(),
    String(userAgent || "").trim(),
    String(language || "").trim().slice(0, 80),
  ].join("\n");
  return createHmac("sha256", String(salt || "vt-analytics"))
    .update(material)
    .digest("hex")
    .slice(0, 16);
}

export function deviceKind(userAgent = "", headers = {}) {
  const ua = String(userAgent || "");
  const headerMap = headers || {};
  const mobileHint = String(headerMap["sec-ch-ua-mobile"] || "");
  const platform = String(headerMap["sec-ch-ua-platform"] || "").replaceAll('"', "");

  // iPad UAs include the word Mobile, so tablets are classified before phones.
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    return "tabletti";
  }
  if (mobileHint === "?0" && /android|ios/i.test(platform)) return "tabletti";
  if (mobileHint === "?1" || /Mobi|iPhone|iPod/i.test(ua)) return "puhelin";
  if (!ua.trim()) return "tuntematon";
  return "tietokone";
}

export function pagePath(pageUrl) {
  const raw = String(pageUrl || "").trim();
  if (!raw) return "/";
  try {
    const url = new URL(raw);
    return `${url.pathname || "/"}${url.hash || ""}`.slice(0, 180);
  } catch {
    return raw.slice(0, 180);
  }
}

export function isIgnoredPath(path) {
  const bare = String(path || "").split("#")[0];
  return bare === "/tilastot" || bare.startsWith("/tilastot/") || bare.startsWith("/api/");
}

export function trafficSource(referrer, pageUrl) {
  const campaign = utmLabel(pageUrl);
  if (campaign) return campaign;

  const host = hostnameOf(referrer);
  if (!host) return "Suora käynti";

  const pageHost = hostnameOf(pageUrl);
  if (pageHost && host === pageHost) return "Suora käynti";

  for (const [pattern, label] of HOST_LABELS) {
    if (pattern.test(host)) return label;
  }
  return host.slice(0, 120);
}

export function isAnalyticsEvent(value) {
  return Boolean(
    value &&
      typeof value === "object" &&
      typeof value.id === "string" &&
      typeof value.ts === "string" &&
      (value.type === "pageview" || value.type === "click"),
  );
}

export function visitorLocation(geo) {
  const city = clean(geo?.city, 80);
  const code = String(geo?.country?.code || "")
    .trim()
    .toUpperCase();
  const countryCode = /^[A-Z]{2}$/.test(code) ? code : "";
  let country = clean(geo?.country?.name, 80);
  if (countryCode) {
    try {
      country =
        new Intl.DisplayNames(["fi"], { type: "region" }).of(countryCode) ||
        country;
    } catch {
      // Keep the name that arrived with the geo header.
    }
  }
  return {
    visitorCountry: country,
    visitorCountryCode: countryCode,
    visitorCity: city,
  };
}

export function isFinland(event) {
  const code = String(event?.visitorCountryCode || "").toUpperCase();
  if (code === "FI") return true;
  const name = String(event?.visitorCountry || "")
    .trim()
    .toLowerCase();
  return name === "suomi" || name === "finland";
}

export function buildPageviewEvent(input = {}) {
  const now = input.now instanceof Date ? input.now : new Date();
  const path = pagePath(input.pageUrl);
  if (isIgnoredPath(path)) return null;

  const userAgent = String(input.userAgent || "");
  const headers = input.headers || {};
  const location = visitorLocation(input.geo);
  return {
    id: newEventId(),
    ts: now.toISOString(),
    type: "pageview",
    path,
    target: "",
    kind: "",
    comedian: "",
    show: "",
    city: "",
    source: trafficSource(input.referrer, input.pageUrl),
    device: deviceKind(userAgent, headers),
    visitor: visitorHash(input.salt, {
      ip: input.ip,
      userAgent,
      language: headers["accept-language"] || "",
    }),
    ...location,
  };
}

export function buildClickEvent(input = {}) {
  const kind = String(input.kind || "").trim();
  if (!CLICK_KINDS.has(kind)) return null;

  const label = clean(input.label, 200);
  const href = clean(input.href, 500);
  if (!label && !href) return null;

  const now = input.now instanceof Date ? input.now : new Date();
  const path = pagePath(input.pageUrl || "/");
  if (isIgnoredPath(path)) return null;

  const meta = sanitizeMeta(input.meta);
  const userAgent = String(input.userAgent || "");
  const headers = input.headers || {};
  const comedian = clean(meta.comedian, 80);
  const city = clean(meta.city, 80);
  const venue = clean(meta.venue, 80);
  const date = clean(meta.date, 40);
  const place = [venue, city].filter(Boolean).join(", ");
  const show =
    kind === "ticket"
      ? [place || label || "Tuntematon keikka", date].filter(Boolean).join(" · ")
      : "";
  const location = visitorLocation(input.geo);

  return {
    id: newEventId(),
    ts: now.toISOString(),
    type: "click",
    path,
    target: clickTarget({ kind, label, comedian, show }),
    kind,
    comedian,
    show,
    city: kind === "ticket" ? city : "",
    source: trafficSource(input.referrer, input.pageUrl),
    device: deviceKind(userAgent, headers),
    visitor: visitorHash(input.salt, {
      ip: input.ip,
      userAgent,
      language: headers["accept-language"] || "",
    }),
    ...location,
  };
}

export function readFilters(filters) {
  const source =
    filters && typeof filters === "object" ? filters : { range: filters };
  return {
    range: normalizeRangeKey(source.range),
    place: normalizePlace(source.place || source.maa),
    device: normalizeDevice(source.device || source.laite),
  };
}

export function filterEvents(events, filters, now = new Date()) {
  const selected = readFilters(filters);
  const range = resolveRange(selected.range, helsinkiDay(now));
  return (Array.isArray(events) ? events : []).filter((event) => {
    if (!isAnalyticsEvent(event)) return false;
    const day = helsinkiDay(event.ts);
    if (!day) return false;
    if (range.start && day < range.start) return false;
    if (day > range.end) return false;
    if (!matchesPlace(event, selected.place)) return false;
    if (!matchesDevice(event, selected.device)) return false;
    return true;
  });
}

export function aggregateEvents(events, filters, now = new Date()) {
  const selected = readFilters(filters);
  const today = helsinkiDay(now);
  const range = resolveRange(selected.range, today);
  const inRange = (Array.isArray(events) ? events : []).filter((event) => {
    if (!isAnalyticsEvent(event)) return false;
    const day = helsinkiDay(event.ts);
    if (!day) return false;
    if (range.start && day < range.start) return false;
    return day <= range.end;
  });
  const placeCounts = { suomi: 0, ulkomaat: 0, tuntematon: 0 };
  for (const event of inRange) {
    if (event.type !== "pageview") continue;
    if (isFinland(event)) placeCounts.suomi += 1;
    else if (isForeign(event)) placeCounts.ulkomaat += 1;
    else placeCounts.tuntematon += 1;
  }
  const filtered = inRange.filter(
    (event) =>
      matchesPlace(event, selected.place) &&
      matchesDevice(event, selected.device),
  );

  const visitsByDay = new Map();
  const visitorsByDay = new Map();
  const pages = new Map();
  const clicks = new Map();
  const comedians = new Map();
  const tickets = new Map();
  const sources = new Map();
  const devices = new Map();
  const countries = new Map();
  const cities = new Map();
  const visitorSet = new Set();

  let visitCount = 0;
  let clickCount = 0;

  for (const event of filtered) {
    const day = helsinkiDay(event.ts);
    if (event.type === "pageview") {
      visitCount += 1;
      visitorSet.add(event.visitor);
      visitsByDay.set(day, (visitsByDay.get(day) || 0) + 1);
      const dayVisitors = visitorsByDay.get(day) || new Set();
      dayVisitors.add(event.visitor);
      visitorsByDay.set(day, dayVisitors);
      bump(pages, event.path || "/");
      bump(sources, event.source || "Suora käynti");
      bump(devices, event.device || "tuntematon");
      const countryName = countryLabel(event);
      const country = countries.get(countryName) || {
        count: 0,
        visitors: new Set(),
      };
      country.count += 1;
      country.visitors.add(event.visitor);
      countries.set(countryName, country);
      const cityName = cityLabel(event);
      const cityKey = `${countryName}\n${cityName}`;
      const city = cities.get(cityKey) || {
        name: cityName,
        country: countryName,
        count: 0,
      };
      city.count += 1;
      cities.set(cityKey, city);
      continue;
    }

    clickCount += 1;
    bump(clicks, event.target || "Klikkaus");
    if (event.comedian) bump(comedians, event.comedian);
    if (event.kind === "ticket") {
      const name = event.show || event.target || "Tuntematon keikka";
      const row = tickets.get(name) || { count: 0, city: event.city || "" };
      row.count += 1;
      if (!row.city && event.city) row.city = event.city;
      tickets.set(name, row);
    }
  }

  const firstEventDay = filtered.reduce((earliest, event) => {
    const day = helsinkiDay(event.ts);
    if (!day) return earliest;
    if (!earliest || day < earliest) return day;
    return earliest;
  }, "");

  const startDay = range.start || firstEventDay || null;
  const endDay = range.end;
  const spanYears = Boolean(
    startDay && endDay && startDay.slice(0, 4) !== endDay.slice(0, 4),
  );
  const dayList =
    startDay && endDay && startDay <= endDay ? eachDay(startDay, endDay) : [];

  const recent = filtered
    .filter((event) => event.type === "pageview")
    .sort((a, b) => String(b.ts).localeCompare(String(a.ts)))
    .slice(0, 40)
    .map((event) => ({
      ts: event.ts,
      time: formatFinnishTime(event.ts),
      path: event.path || "/",
      country: countryLabel(event),
      city: cityLabel(event),
      source: event.source || "Suora käynti",
      device: event.device || "tuntematon",
    }));

  return {
    rangeKey: range.key,
    place: selected.place,
    device: selected.device,
    placeCounts,
    startDay,
    endDay,
    periodLabel: periodLabel(range.key, startDay, endDay, filtered.length),
    totals: {
      visits: visitCount,
      visitors: visitorSet.size,
      clicks: clickCount,
    },
    days: dayList.map((date) => ({
      date,
      label: dayTick(date, spanYears),
      visits: visitsByDay.get(date) || 0,
      visitors: visitorsByDay.get(date)?.size || 0,
    })),
    pages: rank(pages, 20),
    clicks: rank(clicks, 20),
    comedians: rank(comedians, 20),
    tickets: [...tickets.entries()]
      .map(([name, row]) => ({ name, city: row.city || "", count: row.count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fi"))
      .slice(0, 50),
    sources: rank(sources, 20),
    countries: [...countries.entries()]
      .map(([name, row]) => ({
        name,
        count: row.count,
        visitors: row.visitors.size,
      }))
      .sort(comparePlaceRows)
      .slice(0, 20),
    cities: [...cities.values()].sort(comparePlaceRows).slice(0, 20),
    recent,
    devices: DEVICE_ORDER.filter(
      (name) => name !== "tuntematon" || (devices.get(name) || 0) > 0,
    ).map((name) => ({ name, count: devices.get(name) || 0 })),
  };
}

export function typeLabel(event) {
  if (!event || event.type === "pageview") return "Sivukäynti";
  if (event.kind === "ticket") return "Lippuklikki";
  if (event.kind === "social") return "Someklikki";
  if (event.kind === "clip") return "Klippiklikki";
  if (event.kind === "comedian") return "Koomikkokortti";
  if (event.kind === "button") return "Painike";
  return "Klikkaus";
}

export function eventsToCsv(events) {
  const header = [
    "aika",
    "tyyppi",
    "sivu",
    "kohde",
    "koomikko",
    "keikka",
    "kaupunki",
    "lähde",
    "laite",
    "kävijä",
    "kävijän maa",
    "kävijän kaupunki",
  ];
  const lines = [header.join(";")];
  const sorted = [...(Array.isArray(events) ? events : [])]
    .filter(isAnalyticsEvent)
    .sort((a, b) => String(a.ts).localeCompare(String(b.ts)));

  for (const event of sorted) {
    lines.push(
      [
        formatFinnishTime(event.ts),
        typeLabel(event),
        event.path || "",
        event.target || "",
        event.comedian || "",
        event.show || "",
        event.city || "",
        event.source || "",
        event.device || "",
        event.visitor || "",
        event.visitorCountry || "",
        event.visitorCity || "",
      ]
        .map(csvCell)
        .join(";"),
    );
  }

  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function csvFilename(filters) {
  const selected = readFilters(filters);
  const range =
    selected.range === "all"
      ? "kaikki"
      : selected.range === "30"
        ? "30-paivaa"
        : "7-paivaa";
  const place = selected.place === "kaikki" ? "" : `-${selected.place}`;
  const device = selected.device === "kaikki" ? "" : `-${selected.device}`;
  return `tilastot-${range}${place}${device}.csv`;
}

export function dedupeEvents(events) {
  const seen = new Set();
  const out = [];
  for (const event of Array.isArray(events) ? events : []) {
    if (!isAnalyticsEvent(event) || seen.has(event.id)) continue;
    seen.add(event.id);
    out.push(event);
  }
  return out;
}

function normalizePlace(value) {
  const raw = String(value || "")
    .trim()
    .toLowerCase();
  if (raw === "suomi" || raw === "fi" || raw === "finland") return "suomi";
  if (raw === "ulkomaat" || raw === "muu" || raw === "foreign") return "ulkomaat";
  return "kaikki";
}

function normalizeDevice(value) {
  const raw = String(value || "")
    .trim()
    .toLowerCase();
  if (raw === "puhelin" || raw === "tabletti" || raw === "tietokone") return raw;
  return "kaikki";
}

function isForeign(event) {
  if (isFinland(event)) return false;
  const code = String(event?.visitorCountryCode || "").toUpperCase();
  if (/^[A-Z]{2}$/.test(code)) return true;
  const name = String(event?.visitorCountry || "")
    .trim()
    .toLowerCase();
  return Boolean(name) && name !== "ei tiedossa";
}

function matchesPlace(event, place) {
  if (place === "suomi") return isFinland(event);
  if (place === "ulkomaat") return isForeign(event);
  return true;
}

function matchesDevice(event, device) {
  if (device === "kaikki") return true;
  return event?.device === device;
}

function countryLabel(event) {
  return clean(event?.visitorCountry, 80) || "Ei tiedossa";
}

function cityLabel(event) {
  return clean(event?.visitorCity, 80) || "Ei kaupunkia";
}

function comparePlaceRows(a, b) {
  const aUnknown = String(a.name).startsWith("Ei ");
  const bUnknown = String(b.name).startsWith("Ei ");
  if (aUnknown !== bUnknown) return aUnknown ? 1 : -1;
  return b.count - a.count || a.name.localeCompare(b.name, "fi");
}

function resolveRange(key, today) {
  if (key === "all") return { key: "all", start: null, end: today };
  const length = key === "30" ? 30 : 7;
  return {
    key: length === 30 ? "30" : "7",
    start: addDays(today, -(length - 1)),
    end: today,
  };
}

function eachDay(start, end) {
  const days = [];
  for (let day = start; day && day <= end; day = addDays(day, 1)) {
    days.push(day);
    if (days.length > 4000) break;
  }
  return days;
}

function periodLabel(key, startDay, endDay, count) {
  if (key === "all" && !count) return "Koko aika";
  if (!startDay || !endDay) return "Koko aika";
  if (startDay === endDay) return formatFinnishDate(startDay);
  return `${formatFinnishDate(startDay)}–${formatFinnishDate(endDay)}`;
}

function dayTick(day, spanYears) {
  const [year, month, date] = String(day).split("-").map(Number);
  if (!year || !month || !date) return day;
  if (spanYears) return `${date}.${month}.${String(year).slice(2)}`;
  return `${date}.${month}.`;
}

function rank(counts, limit) {
  const sorted = [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .filter((row) => row.name && row.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fi"));
  if (sorted.length <= limit) return sorted;
  const head = sorted.slice(0, limit);
  const rest = sorted.slice(limit).reduce((sum, row) => sum + row.count, 0);
  if (rest > 0) head.push({ name: "Muut", count: rest });
  return head;
}

function bump(map, key) {
  const name = clean(key, 180) || "—";
  map.set(name, (map.get(name) || 0) + 1);
}

function clickTarget({ kind, label, comedian, show }) {
  if (kind === "ticket") return `Liput · ${show || label || "keikka"}`;
  if (kind === "comedian") return `Koomikko · ${comedian || label || "koomikko"}`;
  if (label) return label;
  if (kind === "social") return comedian ? `${comedian} · some` : "Some";
  if (kind === "clip") return comedian ? `${comedian} · klippi` : "Klippi";
  if (kind === "button") return "Painike";
  return kind;
}

function utmLabel(pageUrl) {
  try {
    const url = new URL(String(pageUrl || ""));
    const source = clean(url.searchParams.get("utm_source"), 60);
    const medium = clean(url.searchParams.get("utm_medium"), 60);
    const campaign = clean(url.searchParams.get("utm_campaign"), 60);
    const bits = [source, medium].filter(Boolean).join(" / ");
    if (!bits && !campaign) return "";
    return (campaign ? `${bits || "kampanja"} (${campaign})` : bits).slice(0, 120);
  } catch {
    return "";
  }
}

function hostnameOf(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    return new URL(raw).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== "object") return {};
  const cleanMeta = {};
  for (const [key, value] of Object.entries(meta).slice(0, 8)) {
    const name = clean(key, 40);
    const text = clean(value, 200);
    if (!name || !text) continue;
    cleanMeta[name] = text;
  }
  return cleanMeta;
}

function clean(value, max) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[;"\r\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}
