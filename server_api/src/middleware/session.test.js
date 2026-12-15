/**
 * @file Tests for the session over HTTP: the cookie and header tokens, their renewal and expiry, sign-out, and the refusal of requests without a session or for another country.
 *
 * The app runs on stub services and a clock the tests move, so these tests
 * need no database.
 */

import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { createApp } from "../app.js";
import { ERROR_CODES, MatcherError } from "../errors.js";
import { SessionTokens } from "../services/sessionTokens.js";

const SECRET = "a test secret that is long enough to sign tokens";
const LIFETIME_MS = 300_000;
const MINUTE_MS = 60_000;
const START_MS = Date.UTC(2026, 11, 15, 12, 0, 0);
const OWN_COUNTRY = "9";
const OTHER_COUNTRY = "2";
const PASSWORD = "give us 100 please";
const JSON_HEADERS = Object.freeze({ "Content-Type": "application/json" });
const EXPIRED_COOKIE_DATE = "Thu, 01 Jan 1970 00:00:00 GMT";

const clock = { nowMs: START_MS };
let server;
let baseUrl;

/**
 * Account service stub: every country has the test password.
 */
const accounts = {
  /**
   * Returns the country when the password is the test password.
   *
   * @param {{countryId: string, password: string}} credentials - The country and the password.
   * @returns {Promise<{id: string, name: string}>} The country.
   */
  async signIn({ countryId, password }) {
    if (password !== PASSWORD) {
      throw new MatcherError(ERROR_CODES.WRONG_CREDENTIALS, "The country or the password is wrong.");
    }
    return this.findCountry(countryId);
  },

  /**
   * Returns a country by id.
   *
   * @param {string} countryId - The country.
   * @returns {Promise<{id: string, name: string}>} The country.
   */
  async findCountry(countryId) {
    return { id: countryId, name: `Country ${countryId}` };
  },
};

/**
 * Trade data stub that echoes the country it is asked about.
 */
const tradeData = {
  /**
   * Lists the countries.
   *
   * @returns {Promise<object[]>} One country.
   */
  listCountries: async () => [{ id: OWN_COUNTRY, name: "Country 9" }],

  /**
   * Lists the products.
   *
   * @returns {Promise<object[]>} One product.
   */
  listProducts: async () => [{ id: "15", name: "Wheat" }],

  /**
   * Echoes the country of the expected imports.
   *
   * @param {string} countryId - The country.
   * @returns {Promise<object>} The country.
   */
  listExpectedImports: async (countryId) => ({ countryId }),
};

/**
 * Matcher stub that echoes what the routes pass it.
 */
const matcher = {
  /**
   * Echoes the listing request.
   *
   * @param {string} kind - Kind of listing.
   * @param {object} request - The request.
   * @returns {Promise<object>} The request.
   */
  placeListing: async (kind, request) => request,

  /**
   * Echoes the filter.
   *
   * @param {string} kind - Kind of listing.
   * @param {object} filter - The filter.
   * @returns {Promise<object>} The filter.
   */
  listListings: async (kind, filter) => filter,

  /**
   * Returns a listing of the other country.
   *
   * @param {string} kind - Kind of listing.
   * @param {string} id - The listing.
   * @returns {Promise<object>} The listing.
   */
  getListing: async (kind, id) => ({ id, userId: OTHER_COUNTRY }),

  /**
   * Echoes the filter.
   *
   * @param {object} filter - The filter.
   * @returns {Promise<object>} The filter.
   */
  listDeals: async (filter) => filter,

  /**
   * Echoes the answering country.
   *
   * @param {string} id - The deal.
   * @param {string} userId - The country.
   * @returns {Promise<object>} The deal id and the country.
   */
  approveDeal: async (id, userId) => ({ id, userId }),
};

/**
 * The parts of a response the tests check.
 *
 * @typedef {object} TestResponse
 * @property {number} status - HTTP status code.
 * @property {any} body - The parsed JSON body, or null for an empty body.
 * @property {string[]} setCookies - The Set-Cookie headers.
 * @property {string | null} headerToken - The X-Session-Token header.
 */

/**
 * Sends a request to the test server.
 *
 * @param {string} method - HTTP method.
 * @param {string} path - Path and query.
 * @param {{body?: unknown, cookie?: string, token?: string, headers?: Record<string, string>}} [options={}] - Body, session cookie value, bearer token and extra headers.
 * @returns {Promise<TestResponse>} The response.
 */
async function send(method, path, { body, cookie, token, headers = {} } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...JSON_HEADERS,
      ...(cookie === undefined ? {} : { Cookie: `session=${cookie}` }),
      ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text === "" ? null : JSON.parse(text),
    setCookies: response.headers.getSetCookie(),
    headerToken: response.headers.get("X-Session-Token"),
  };
}

/**
 * Returns the session cookie's value from Set-Cookie headers.
 *
 * @param {string[]} setCookies - The Set-Cookie headers.
 * @returns {string | undefined} The value, or undefined when no session cookie is set.
 */
const sessionCookieValue = (setCookies) =>
  setCookies.find((cookie) => cookie.startsWith("session="))?.split(";")[0].slice("session=".length);

/**
 * Signs in as the own country with the token in a cookie.
 *
 * @returns {Promise<string>} The session cookie's value.
 */
async function signInWithCookie() {
  const response = await send("POST", "/sign-in", { body: { countryId: OWN_COUNTRY, password: PASSWORD, useCookie: true } });
  return sessionCookieValue(response.setCookies);
}

/**
 * Signs in as the own country with the token in memory.
 *
 * @returns {Promise<string>} The token from the X-Session-Token header.
 */
async function signInWithHeader() {
  return (await send("POST", "/sign-in", { body: { countryId: OWN_COUNTRY, password: PASSWORD } })).headerToken;
}

describe("Sessions over HTTP", () => {
  before(async () => {
    const sessions = new SessionTokens({ secret: SECRET, lifetimeMs: LIFETIME_MS, now: () => new Date(clock.nowMs) });
    server = createApp({ matcher, accounts, tradeData, sessions }).listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    clock.nowMs = START_MS;
  });

  it("sets an HttpOnly, SameSite=Strict cookie with the token's lifetime when the browser accepted cookies", async () => {
    const response = await send("POST", "/sign-in", {
      body: { countryId: OWN_COUNTRY, password: PASSWORD, useCookie: true },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { id: OWN_COUNTRY, name: "Country 9" });
    assert.equal(response.headerToken, null);
    assert.equal(response.setCookies.length, 1);
    const attributes = response.setCookies[0].split("; ");
    assert.ok(attributes.includes("HttpOnly"));
    assert.ok(attributes.includes("SameSite=Strict"));
    assert.ok(attributes.includes("Path=/"));
    assert.ok(attributes.includes("Max-Age=300"));
    assert.ok(!attributes.includes("Secure"));
    assert.ok(!response.setCookies[0].includes(encodeURIComponent(PASSWORD)));
  });

  it("marks the cookie Secure when the request came over HTTPS through a local proxy", async () => {
    const response = await send("POST", "/sign-in", {
      body: { countryId: OWN_COUNTRY, password: PASSWORD, useCookie: true },
      headers: { "X-Forwarded-Proto": "https" },
    });

    assert.ok(response.setCookies[0].split("; ").includes("Secure"));
  });

  it("sends the token in a header and sets no cookie when the browser declined cookies", async () => {
    const response = await send("POST", "/sign-in", { body: { countryId: OWN_COUNTRY, password: PASSWORD } });

    assert.equal(response.status, 200);
    assert.deepEqual(response.setCookies, []);
    assert.match(response.headerToken, /^[\w-]+\.[\w-]+$/);
  });

  it("sets no cookie and sends no token for a wrong password", async () => {
    const response = await send("POST", "/sign-in", {
      body: { countryId: OWN_COUNTRY, password: "wrong", useCookie: true },
    });

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, ERROR_CODES.WRONG_CREDENTIALS);
    assert.deepEqual(response.setCookies, []);
    assert.equal(response.headerToken, null);
  });

  it("refuses a data request without a token or with a forged one", async () => {
    for (const options of [{}, { cookie: "forged.token" }, { token: "forged.token" }]) {
      const response = await send("GET", "/products", options);

      assert.equal(response.status, 401);
      assert.equal(response.body.error.code, ERROR_CODES.SESSION_EXPIRED);
      assert.deepEqual(response.setCookies, []);
    }
  });

  it("keeps the country list and the health check public", async () => {
    assert.equal((await send("GET", "/countries")).status, 200);
    assert.equal((await send("GET", "/health")).status, 200);
  });

  it("answers a data request with a valid cookie and renews the cookie", async () => {
    const cookie = await signInWithCookie();
    clock.nowMs += MINUTE_MS;

    const response = await send("GET", "/products", { cookie });

    assert.equal(response.status, 200);
    const renewedCookie = sessionCookieValue(response.setCookies);
    assert.ok(renewedCookie);
    assert.notEqual(renewedCookie, cookie);
    assert.equal(response.headerToken, null);
  });

  it("keeps a session alive past 5 minutes with regular requests", async () => {
    let cookie = await signInWithCookie();

    for (let step = 0; step < 4; step += 1) {
      clock.nowMs += 4 * MINUTE_MS;
      const response = await send("GET", "/products", { cookie });
      assert.equal(response.status, 200);
      cookie = sessionCookieValue(response.setCookies);
    }
  });

  it("refuses a request after 5 minutes without one, and does not renew the expired token", async () => {
    const cookie = await signInWithCookie();
    clock.nowMs += LIFETIME_MS;

    const response = await send("GET", "/products", { cookie });

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, ERROR_CODES.SESSION_EXPIRED);
    assert.equal(sessionCookieValue(response.setCookies), undefined);
  });

  it("renews a header token in the response header, without a cookie", async () => {
    const token = await signInWithHeader();
    clock.nowMs += MINUTE_MS;

    const response = await send("GET", "/products", { token });

    assert.equal(response.status, 200);
    assert.deepEqual(response.setCookies, []);
    assert.ok(response.headerToken);
    assert.notEqual(response.headerToken, token);
  });

  it("refuses requests about another country", async () => {
    const token = await signInWithHeader();
    const refusals = [
      send("GET", `/countries/${OTHER_COUNTRY}/expected-imports`, { token }),
      send("PUT", `/countries/${OTHER_COUNTRY}/password`, {
        token,
        body: { currentPassword: PASSWORD, newPassword: "a new password" },
      }),
      send("POST", "/orders", { token, body: { userId: OTHER_COUNTRY, productId: "15", amount: 5 } }),
      send("PUT", "/offers/total", { token, body: { userId: OTHER_COUNTRY, productId: "15", amount: 5 } }),
      send("GET", `/orders?userId=${OTHER_COUNTRY}`, { token }),
      send("GET", `/deals?userId=${OTHER_COUNTRY}`, { token }),
      send("GET", "/orders/4", { token }),
      send("POST", "/deals/abc/approve", { token, body: { userId: OTHER_COUNTRY } }),
    ];

    for (const response of await Promise.all(refusals)) {
      assert.equal(response.status, 403);
      assert.equal(response.body.error.code, ERROR_CODES.NOT_YOUR_COUNTRY);
    }
  });

  it("takes the country from the token when the request names none", async () => {
    const token = await signInWithHeader();

    assert.deepEqual((await send("GET", `/countries/${OWN_COUNTRY}/expected-imports`, { token })).body, {
      countryId: OWN_COUNTRY,
    });
    assert.equal((await send("POST", "/orders", { token, body: { productId: "15", amount: 5 } })).body.userId, OWN_COUNTRY);
    assert.equal((await send("GET", "/deals", { token })).body.userId, OWN_COUNTRY);
    assert.equal((await send("GET", "/offers", { token })).body.userId, OWN_COUNTRY);
    assert.equal((await send("POST", "/deals/abc/approve", { token })).body.userId, OWN_COUNTRY);
  });

  it("says who is signed in, and refuses without a session", async () => {
    const cookie = await signInWithCookie();

    const signedIn = await send("GET", "/session", { cookie });
    const signedOut = await send("GET", "/session");

    assert.equal(signedIn.status, 200);
    assert.deepEqual(signedIn.body, { id: OWN_COUNTRY, name: "Country 9" });
    assert.equal(signedOut.status, 401);
    assert.equal(signedOut.body.error.code, ERROR_CODES.SESSION_EXPIRED);
  });

  it("moves a header session into a cookie", async () => {
    const token = await signInWithHeader();

    const response = await send("POST", "/session/cookie", { token });

    assert.equal(response.status, 200);
    assert.equal(response.headerToken, null);
    const cookie = sessionCookieValue(response.setCookies);
    assert.equal((await send("GET", "/session", { cookie })).status, 200);
  });

  it("clears the cookie on sign-out, without renewing it first", async () => {
    const cookie = await signInWithCookie();

    const response = await send("POST", "/sign-out", { cookie });

    assert.equal(response.status, 204);
    assert.equal(response.setCookies.length, 1);
    assert.match(response.setCookies[0], /^session=;/);
    assert.ok(response.setCookies[0].includes(`Expires=${EXPIRED_COOKIE_DATE}`));
    assert.equal(response.headerToken, null);
  });
});
