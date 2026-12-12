import assert from "node:assert/strict";
import test from "node:test";
import {
  aggregateEvents,
  buildClickEvent,
  buildPageviewEvent,
  csvFilename,
  deviceKind,
  discordNotificationsEnabled,
  eventsToCsv,
  helsinkiDay,
  trafficSource,
  visitorHash,
} from "./engine.mjs";

const NOW = new Date("2026-12-11T12:00:00.000Z");

test("Helsinki day follows winter and summer offsets", () => {
  assert.equal(helsinkiDay("2026-12-11T22:30:00.000Z"), "2026-12-12");
  assert.equal(helsinkiDay("2026-06-11T21:30:00.000Z"), "2026-06-12");
  assert.equal(helsinkiDay("2026-12-11T12:00:00.000Z"), "2026-12-11");
});

test("device kind distinguishes phones, tablets and computers", () => {
  assert.equal(
    deviceKind(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Mobile/15E148",
    ),
    "puhelin",
  );
  assert.equal(
    deviceKind(
      "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Mobile/15E148 Safari",
    ),
    "tabletti",
  );
  assert.equal(
    deviceKind("Mozilla/5.0 (Linux; Android 14) AppleWebKit Chrome/120 Safari"),
    "tabletti",
  );
  assert.equal(
    deviceKind(
      "Mozilla/5.0 (Linux; Android 14; Pixel) AppleWebKit Chrome/120 Mobile Safari",
    ),
    "puhelin",
  );
  assert.equal(deviceKind("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120"), "tietokone");
  assert.equal(deviceKind("", { "sec-ch-ua-mobile": "?1" }), "puhelin");
  assert.equal(deviceKind(""), "tuntematon");
});

test("traffic source prefers campaign, then known sites, then direct", () => {
  assert.equal(
    trafficSource("", "https://standuptulokkaat.fi/?utm_source=instagram&utm_medium=bio"),
    "instagram / bio",
  );
  assert.equal(
    trafficSource("https://l.instagram.com/abc", "https://standuptulokkaat.fi/"),
    "Instagram",
  );
  assert.equal(trafficSource("", "https://standuptulokkaat.fi/"), "Suora käynti");
  assert.equal(
    trafficSource("https://standuptulokkaat.fi/uutinen", "https://www.standuptulokkaat.fi/"),
    "Suora käynti",
  );
  assert.equal(
    trafficSource("https://example.com/juttu", "https://standuptulokkaat.fi/"),
    "example.com",
  );
});

test("visitor hash is stable, short, and hides the IP", () => {
  const left = visitorHash("suola", {
    ip: "203.0.113.8",
    userAgent: "Mozilla/5.0",
    language: "fi",
  });
  const right = visitorHash("suola", {
    ip: "203.0.113.8",
    userAgent: "Mozilla/5.0",
    language: "fi",
  });
  const other = visitorHash("suola", {
    ip: "203.0.113.9",
    userAgent: "Mozilla/5.0",
    language: "fi",
  });
  assert.equal(left, right);
  assert.notEqual(left, other);
  assert.match(left, /^[a-f0-9]{16}$/);
  assert.equal(left.includes("203.0.113.8"), false);
});

test("click labels name tickets, comedians and buttons", () => {
  const ticket = buildClickEvent({
    kind: "ticket",
    label: "Savoy, Helsinki",
    href: "https://liput.example/savoy",
    pageUrl: "https://standuptulokkaat.fi/#keikat",
    meta: { city: "Helsinki", venue: "Savoy", date: "12.3." },
    userAgent: "Mozilla/5.0 (Windows NT 10.0)",
    salt: "suola",
    ip: "203.0.113.8",
    now: NOW,
  });
  assert.equal(ticket.target, "Liput · Savoy, Helsinki · 12.3.");
  assert.equal(ticket.city, "Helsinki");
  assert.equal(ticket.path, "/#keikat");

  const card = buildClickEvent({
    kind: "comedian",
    label: "Harri Muikkula",
    href: "#harri-muikkula",
    meta: { comedian: "Harri Muikkula" },
    pageUrl: "https://standuptulokkaat.fi/",
    salt: "suola",
    now: NOW,
  });
  assert.equal(card.target, "Koomikko · Harri Muikkula");
  assert.equal(card.comedian, "Harri Muikkula");
  assert.equal(buildClickEvent({ kind: "nope", label: "x", href: "y" }), null);
  assert.equal(
    buildPageviewEvent({
      pageUrl: "https://standuptulokkaat.fi/tilastot",
      salt: "suola",
      now: NOW,
    }),
    null,
  );
});

test("aggregate counts visits, uniques, clicks and fills the range", () => {
  const shared = {
    salt: "suola",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile",
    ip: "203.0.113.8",
  };
  const events = [
    buildPageviewEvent({
      ...shared,
      pageUrl: "https://standuptulokkaat.fi/",
      referrer: "https://instagram.com/p/1",
      now: new Date("2026-12-11T10:00:00.000Z"),
    }),
    buildPageviewEvent({
      ...shared,
      pageUrl: "https://standuptulokkaat.fi/#keikat",
      referrer: "https://instagram.com/p/1",
      now: new Date("2026-12-11T11:00:00.000Z"),
    }),
    buildPageviewEvent({
      ...shared,
      ip: "198.51.100.4",
      userAgent: "Mozilla/5.0 (Windows NT 10.0)",
      pageUrl: "https://standuptulokkaat.fi/",
      now: new Date("2026-12-10T12:00:00.000Z"),
    }),
    buildPageviewEvent({
      ...shared,
      pageUrl: "https://standuptulokkaat.fi/",
      now: new Date("2026-12-11T22:30:00.000Z"),
    }),
    buildClickEvent({
      ...shared,
      kind: "ticket",
      label: "Savoy, Helsinki",
      href: "https://liput.example/savoy",
      meta: { city: "Helsinki", venue: "Savoy", date: "12.3." },
      pageUrl: "https://standuptulokkaat.fi/",
      now: new Date("2026-12-11T11:05:00.000Z"),
    }),
    buildClickEvent({
      ...shared,
      kind: "social",
      label: "Aino Saarinen · Instagram",
      href: "https://instagram.com/aino",
      meta: { comedian: "Aino Saarinen", platform: "Instagram" },
      pageUrl: "https://standuptulokkaat.fi/",
      now: new Date("2026-12-11T11:06:00.000Z"),
    }),
  ];

  const summary = aggregateEvents(events, "7", NOW);
  assert.equal(summary.rangeKey, "7");
  assert.equal(summary.days.length, 7);
  assert.equal(summary.totals.visits, 3);
  assert.equal(summary.totals.visitors, 2);
  assert.equal(summary.totals.clicks, 2);
  const dec11 = summary.days.find((day) => day.date === "2026-12-11");
  assert.equal(dec11.visits, 2);
  assert.equal(dec11.visitors, 1);
  assert.equal(summary.sources[0].name, "Instagram");
  assert.equal(
    summary.clicks.some((row) => row.name.startsWith("Liput")),
    true,
  );
  assert.equal(
    summary.clicks.some((row) => row.name.includes("Aino")),
    true,
  );
  assert.equal(summary.comedians[0].name, "Aino Saarinen");
  assert.equal(summary.tickets[0].city, "Helsinki");
  assert.equal(summary.pages.some((row) => row.name === "/#keikat"), true);

  const all = aggregateEvents(events, "all", NOW);
  assert.equal(all.totals.visits, 3);
  assert.equal(all.startDay, "2026-12-10");
});

test("country filter keeps Finland and drops foreign visits", () => {
  const finland = buildPageviewEvent({
    pageUrl: "https://standuptulokkaat.fi/",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile",
    ip: "203.0.113.8",
    salt: "suola",
    now: NOW,
    geo: { city: "Tampere", country: { code: "FI", name: "Finland" } },
  });
  const abroad = buildPageviewEvent({
    pageUrl: "https://standuptulokkaat.fi/",
    userAgent: "Mozilla/5.0 (Windows NT 10.0)",
    ip: "198.51.100.9",
    salt: "suola",
    now: NOW,
    geo: { city: "Ashburn", country: { code: "US", name: "United States" } },
  });
  const ticket = buildClickEvent({
    kind: "ticket",
    label: "Savoy, Helsinki",
    href: "https://liput.example/savoy",
    meta: { city: "Helsinki", venue: "Savoy", date: "12.3." },
    pageUrl: "https://standuptulokkaat.fi/",
    salt: "suola",
    now: NOW,
    geo: { city: "Tampere", country: { code: "FI" } },
  });

  assert.equal(finland.visitorCountry, "Suomi");
  assert.equal(finland.visitorCountryCode, "FI");
  assert.equal(finland.visitorCity, "Tampere");
  assert.equal(ticket.city, "Helsinki");
  assert.equal(ticket.visitorCity, "Tampere");

  const onlyFinland = aggregateEvents([finland, abroad, ticket], { range: "7", maa: "suomi" }, NOW);
  assert.equal(onlyFinland.totals.visits, 1);
  assert.equal(onlyFinland.totals.clicks, 1);
  assert.equal(onlyFinland.countries[0].name, "Suomi");
  assert.equal(onlyFinland.cities[0].name, "Tampere");
  assert.equal(onlyFinland.recent[0].country, "Suomi");
  assert.equal(onlyFinland.placeCounts.ulkomaat, 1);

  const foreign = aggregateEvents([finland, abroad], { range: "7", maa: "ulkomaat" }, NOW);
  assert.equal(foreign.totals.visits, 1);
  assert.equal(foreign.countries[0].name, abroad.visitorCountry);
  assert.equal(foreign.recent[0].city, "Ashburn");

  const phones = aggregateEvents([finland, abroad], { range: "7", laite: "puhelin" }, NOW);
  assert.equal(phones.totals.visits, 1);
  assert.equal(phones.device, "puhelin");
});

test("csv is excel-friendly and escapes dangerous cells", () => {
  const event = buildClickEvent({
    kind: "button",
    label: '=HYPERLINK("http://evil")',
    href: "#keikat",
    pageUrl: "https://standuptulokkaat.fi/",
    salt: "suola",
    now: NOW,
  });
  event.comedian = "A;B";
  const csv = eventsToCsv([event]);
  assert.equal(csv.startsWith("\uFEFF"), true);
  assert.match(csv, /aika;tyyppi;sivu;kohde/);
  assert.match(csv, /Painike/);
  assert.match(csv, /'=HYPERLINK/);
  assert.match(csv, /"A;B"/);
  assert.equal(csvFilename("all"), "tilastot-kaikki.csv");
  assert.equal(csvFilename("30"), "tilastot-30-paivaa.csv");
});

test("discord notifications follow the webhook and the off switch", () => {
  const previousUrl = process.env.DISCORD_WEBHOOK_URL;
  const previousFlag = process.env.DISCORD_NOTIFICATIONS;
  try {
    delete process.env.DISCORD_WEBHOOK_URL;
    delete process.env.DISCORD_NOTIFICATIONS;
    delete process.env.GIG_SYNC_ALERT_WEBHOOK_URL;
    delete process.env.VITE_GIG_SYNC_ALERT_WEBHOOK_URL;
    assert.equal(discordNotificationsEnabled(), false);

    process.env.DISCORD_WEBHOOK_URL = "https://discord.example/webhook";
    assert.equal(discordNotificationsEnabled(), true);

    process.env.DISCORD_NOTIFICATIONS = "false";
    assert.equal(discordNotificationsEnabled(), false);

    process.env.DISCORD_NOTIFICATIONS = "ei";
    assert.equal(discordNotificationsEnabled(), false);
  } finally {
    if (previousUrl === undefined) delete process.env.DISCORD_WEBHOOK_URL;
    else process.env.DISCORD_WEBHOOK_URL = previousUrl;
    if (previousFlag === undefined) delete process.env.DISCORD_NOTIFICATIONS;
    else process.env.DISCORD_NOTIFICATIONS = previousFlag;
  }
});
