/**
 * @file Issues and checks signed session tokens that hold only a country id and an expiry time.
 *
 * Tokens are stateless: the server keeps no session table and no session in
 * memory. A token is valid while its HMAC signature matches and its expiry
 * time has not come.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

const SIGNATURE_ALGORITHM = "sha256";
const TOKEN_PART_SEPARATOR = ".";
const TOKEN_PART_COUNT = 2;
const COUNTRY_ID_PATTERN = /^\d{1,10}$/;

/**
 * What a valid token says.
 *
 * @typedef {object} SessionClaims
 * @property {string} countryId - The signed-in country.
 * @property {number} expiresAtMs - When the token stops being valid, in milliseconds since the epoch.
 */

/**
 * A new token and when it expires.
 *
 * @typedef {object} IssuedSession
 * @property {string} token - The signed token to send to the browser.
 * @property {number} expiresAtMs - When the token stops being valid, in milliseconds since the epoch.
 */

/**
 * Settings of the session tokens.
 *
 * @typedef {object} SessionTokensOptions
 * @property {string} secret - Key of the HMAC signature; never leaves the server.
 * @property {number} lifetimeMs - How long a token stays valid after it is issued.
 * @property {function(): Date} now - The clock.
 */

/**
 * Encodes text as base64url.
 *
 * @param {string | Buffer} value - The text or bytes.
 * @returns {string} The base64url text, without padding.
 */
const toBase64Url = (value) => Buffer.from(value).toString("base64url");

/**
 * Reads the claims of a token's payload part.
 *
 * @param {string} payload - The base64url JSON payload.
 * @returns {SessionClaims | null} The claims, or null when the payload is not a country id and a whole-number expiry.
 */
function parsePayload(payload) {
  try {
    const { c: countryId, e: expiresAtMs } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const isValid = typeof countryId === "string" && COUNTRY_ID_PATTERN.test(countryId) && Number.isSafeInteger(expiresAtMs);
    return isValid ? { countryId, expiresAtMs } : null;
  } catch {
    return null;
  }
}

/**
 * Issues and checks the session tokens of signed-in countries.
 */
export class SessionTokens {
  #secret;
  #lifetimeMs;
  #now;

  /**
   * Creates the token service.
   *
   * @param {SessionTokensOptions} options - The secret, the lifetime and the clock.
   */
  constructor({ secret, lifetimeMs, now }) {
    this.#secret = secret;
    this.#lifetimeMs = lifetimeMs;
    this.#now = now;
  }

  /**
   * How long a token stays valid after it is issued.
   *
   * @returns {number} The lifetime in milliseconds.
   */
  get lifetimeMs() {
    return this.#lifetimeMs;
  }

  /**
   * Issues a token for a country, valid for the lifetime from now.
   *
   * @param {string} countryId - The signed-in country.
   * @returns {IssuedSession} The token and its expiry time.
   */
  issue(countryId) {
    const expiresAtMs = this.#now().getTime() + this.#lifetimeMs;
    const payload = toBase64Url(JSON.stringify({ c: countryId, e: expiresAtMs }));
    return { token: `${payload}${TOKEN_PART_SEPARATOR}${this.#sign(payload)}`, expiresAtMs };
  }

  /**
   * Checks a token's signature and expiry time.
   *
   * @param {unknown} token - The token the browser sent.
   * @returns {SessionClaims | null} The claims of a valid token, or null for a malformed, forged or expired one.
   */
  verify(token) {
    const parts = typeof token === "string" ? token.split(TOKEN_PART_SEPARATOR) : [];
    if (parts.length !== TOKEN_PART_COUNT || !this.#hasValidSignature(parts[0], parts[1])) {
      return null;
    }
    const claims = parsePayload(parts[0]);
    const isExpired = claims === null || claims.expiresAtMs <= this.#now().getTime();
    return isExpired ? null : claims;
  }

  /**
   * Signs a payload with the secret.
   *
   * @param {string} payload - The base64url payload.
   * @returns {string} The base64url HMAC signature.
   */
  #sign(payload) {
    return createHmac(SIGNATURE_ALGORITHM, this.#secret).update(payload).digest("base64url");
  }

  /**
   * Returns whether a signature matches the payload, comparing in constant time.
   *
   * @param {string} payload - The base64url payload.
   * @param {string} signature - The base64url signature the token carries.
   * @returns {boolean} True when the signature is the payload's.
   */
  #hasValidSignature(payload, signature) {
    const expected = Buffer.from(this.#sign(payload));
    const received = Buffer.from(signature);
    return expected.length === received.length && timingSafeEqual(expected, received);
  }
}
