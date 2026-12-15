import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

describe("ticket-notify store", () => {
  /** @type {string} */
  let dir;
  /** @type {typeof import("./store.mjs")} */
  let store;

  before(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "ticket-notify-"));
    process.env.TICKET_NOTIFY_FORCE_FILE = "1";
    process.env.TICKET_NOTIFY_DATA_FILE = path.join(dir, "waitlist.json");
    store = await import(`./store.mjs?test=${Date.now()}`);
  });

  after(async () => {
    delete process.env.TICKET_NOTIFY_FORCE_FILE;
    delete process.env.TICKET_NOTIFY_DATA_FILE;
    await rm(dir, { recursive: true, force: true });
  });

  it("adds unique emails and is idempotent", async () => {
    const first = await store.addSubscriber({
      showId: "lohja-2027-04-21",
      email: "a@example.com",
      city: "Lohja",
      venue: "Opus K",
      date: "21.4.2027",
    });
    const second = await store.addSubscriber({
      showId: "lohja-2027-04-21",
      email: "a@example.com",
      city: "Lohja",
      venue: "Opus K",
      date: "21.4.2027",
    });
    const third = await store.addSubscriber({
      showId: "lohja-2027-04-21",
      email: "b@example.com",
      city: "Lohja",
      venue: "Opus K",
      date: "21.4.2027",
    });

    assert.equal(first.already, false);
    assert.equal(second.already, true);
    assert.equal(third.already, false);

    const waitlist = await store.getWaitlist("lohja-2027-04-21");
    assert.deepEqual(waitlist?.emails, ["a@example.com", "b@example.com"]);
    assert.equal(waitlist?.log.length, 2);
  });

  it("keeps emails in durable log after notify", async () => {
    const waitlist = await store.getWaitlist("lohja-2027-04-21");
    assert.ok(waitlist);
    const marked = store.markNotifiedInLog(
      waitlist,
      ["a@example.com"],
      "https://tickets.example/lohja",
    );
    marked.emails = marked.emails.filter((email) => email !== "a@example.com");
    await store.saveWaitlist(marked);

    const saved = await store.getWaitlist("lohja-2027-04-21");
    assert.deepEqual(saved?.emails, ["b@example.com"]);
    const a = saved?.log.find((entry) => entry.email === "a@example.com");
    assert.ok(a?.notifiedAt);
    assert.equal(a?.ticketUrl, "https://tickets.example/lohja");
    assert.equal(
      saved?.log.find((entry) => entry.email === "b@example.com")?.notifiedAt,
      null,
    );
  });
});
