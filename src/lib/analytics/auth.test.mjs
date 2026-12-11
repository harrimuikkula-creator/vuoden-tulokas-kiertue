import assert from "node:assert/strict";
import test from "node:test";
import { passwordMatches, sessionToken, tokensMatch } from "./auth.mjs";

test("password check accepts only the configured password", () => {
  assert.equal(passwordMatches("oikea-salasana", "oikea-salasana"), true);
  assert.equal(passwordMatches("väärä", "oikea-salasana"), false);
  assert.equal(passwordMatches("oikea-salasana-extra", "oikea-salasana"), false);
  assert.equal(passwordMatches("", "oikea-salasana"), false);
});

test("session token matches the password without storing it", () => {
  const token = sessionToken("oikea-salasana");
  assert.equal(tokensMatch(token, sessionToken("oikea-salasana")), true);
  assert.equal(tokensMatch(token, sessionToken("muu")), false);
  assert.equal(token.includes("oikea-salasana"), false);
  assert.equal(tokensMatch("", ""), false);
});
