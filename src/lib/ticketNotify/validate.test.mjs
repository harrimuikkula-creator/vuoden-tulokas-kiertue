import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeEmail, sanitizeShowId } from "./validate.mjs";

describe("normalizeEmail", () => {
  it("accepts and lowercases valid emails", () => {
    assert.equal(normalizeEmail("  Foo@Example.COM "), "foo@example.com");
  });

  it("rejects empty or invalid", () => {
    assert.equal(normalizeEmail(""), null);
    assert.equal(normalizeEmail("ei-posti"), null);
    assert.equal(normalizeEmail("@x.fi"), null);
  });
});

describe("sanitizeShowId", () => {
  it("keeps city-date ids", () => {
    assert.equal(sanitizeShowId("lohja-2027-04-21"), "lohja-2027-04-21");
  });

  it("strips odd characters", () => {
    assert.equal(sanitizeShowId(" Helsinki!! 2027 "), "helsinki-2027");
  });
});
