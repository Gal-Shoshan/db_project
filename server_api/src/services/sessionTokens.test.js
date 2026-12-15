/**
 * @file Tests for the signed session tokens: what they hold, and when they stop being valid.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SessionTokens } from "./sessionTokens.js";

const SECRET = "a test secret that is long enough to sign tokens";
const OTHER_SECRET = "another test secret that is long enough to sign";
const LIFETIME_MS = 300_000;
const START_MS = Date.UTC(2026, 11, 15, 12, 0, 0);
const COUNTRY_ID = "9";

/**
 * Creates a token service whose clock the test moves.
 *
 * @param {string} [secret=SECRET] - Key of the signature.
 * @returns {{sessions: SessionTokens, clock: {nowMs: number}}} The service and its clock.
 */
function createSessions(secret = SECRET) {
  const clock = { nowMs: START_MS };
  return { sessions: new SessionTokens({ secret, lifetimeMs: LIFETIME_MS, now: () => new Date(clock.nowMs) }), clock };
}

/**
 * Decodes the payload part of a token.
 *
 * @param {string} token - The token.
 * @returns {Record<string, unknown>} The payload.
 */
const decodePayload = (token) => JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString("utf8"));

describe("SessionTokens", () => {
  it("issues a token that names the country until its expiry", () => {
    const { sessions } = createSessions();

    const { token, expiresAtMs } = sessions.issue(COUNTRY_ID);

    assert.equal(expiresAtMs, START_MS + LIFETIME_MS);
    assert.deepEqual(sessions.verify(token), { countryId: COUNTRY_ID, expiresAtMs });
  });

  it("puts only the country id and the expiry time in the token", () => {
    const { sessions } = createSessions();

    const payload = decodePayload(sessions.issue(COUNTRY_ID).token);

    assert.deepEqual(Object.keys(payload).sort(), ["c", "e"]);
    assert.equal(payload.c, COUNTRY_ID);
  });

  it("refuses a token at and after its expiry time", () => {
    const { sessions, clock } = createSessions();
    const { token } = sessions.issue(COUNTRY_ID);

    clock.nowMs = START_MS + LIFETIME_MS - 1;
    assert.notEqual(sessions.verify(token), null);
    clock.nowMs = START_MS + LIFETIME_MS;
    assert.equal(sessions.verify(token), null);
    clock.nowMs = START_MS + 2 * LIFETIME_MS;
    assert.equal(sessions.verify(token), null);
  });

  it("refuses a token whose payload was changed", () => {
    const { sessions } = createSessions();
    const [, signature] = sessions.issue(COUNTRY_ID).token.split(".");
    const forgedPayload = Buffer.from(JSON.stringify({ c: "1", e: START_MS + LIFETIME_MS })).toString("base64url");

    assert.equal(sessions.verify(`${forgedPayload}.${signature}`), null);
  });

  it("refuses a token signed with another secret", () => {
    const { sessions: otherSessions } = createSessions(OTHER_SECRET);
    const { sessions } = createSessions();

    assert.equal(sessions.verify(otherSessions.issue(COUNTRY_ID).token), null);
  });

  it("refuses malformed tokens", () => {
    const { sessions } = createSessions();

    for (const token of [undefined, "", "abc", "a.b.c", "not-base64.sig", 42]) {
      assert.equal(sessions.verify(token), null);
    }
  });
});
