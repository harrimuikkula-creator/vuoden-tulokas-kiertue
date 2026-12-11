import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

test("file store records concurrent visits and clicks", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vt-analytics-"));
  process.env.ANALYTICS_FORCE_FILE = "1";
  process.env.ANALYTICS_DATA_FILE = path.join(dir, "analytics.json");

  const store = await import(`./store.mjs?run=${Date.now()}-${Math.random()}`);
  const saltA = await store.getVisitorSalt();
  const saltB = await store.getVisitorSalt();
  assert.equal(saltA, saltB);
  assert.match(saltA, /^[a-f0-9]{64}$/);

  const ignored = await store.storePageview({
    pageUrl: "https://standuptulokkaat.fi/tilastot",
    userAgent: "Mozilla/5.0",
    ip: "203.0.113.10",
  });
  assert.equal(ignored, false);

  const visit = await store.storePageview({
    pageUrl: "https://standuptulokkaat.fi/#keikat",
    referrer: "https://tiktok.com/@tour",
    userAgent: "Mozilla/5.0 (Windows NT 10.0)",
    ip: "203.0.113.10",
    headers: { "accept-language": "fi-FI" },
  });
  assert.equal(visit, true);

  await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      store.storeClick({
        kind: "button",
        label: `Painike ${index}`,
        href: `#nappi-${index}`,
        pageUrl: "https://standuptulokkaat.fi/",
        userAgent: "Mozilla/5.0 (Windows NT 10.0)",
        ip: "203.0.113.10",
        headers: { "accept-language": "fi-FI" },
      }),
    ),
  );

  const events = await store.readAllEvents();
  assert.equal(events.length, 21);
  const pageview = events.find((event) => event.type === "pageview");
  assert.equal(pageview.path, "/#keikat");
  assert.equal(pageview.source, "TikTok");
  assert.equal(pageview.device, "tietokone");
  assert.equal(String(pageview.visitor).includes("203.0.113"), false);
  const sameVisitor = events.every((event) => event.visitor === pageview.visitor);
  assert.equal(sameVisitor, true);

  const raw = fs.readFileSync(process.env.ANALYTICS_DATA_FILE, "utf8");
  assert.equal(raw.includes("203.0.113"), false);
});
