/**
 * @file Fake server_api for the tests: answers the app's fetch calls from the fixtures, and keeps the changes the app makes until the next test.
 *
 * Like server_api, it needs a session for every request but signing in, out
 * and the country list. A session lives either in the browser's cookie, which
 * the fake keeps as the country it names, or in header tokens that it issues
 * and renews on every request.
 */

import { vi } from "vitest";
import { DEAL_SIDES } from "@/features/deal-proposals/dealProposals.js";
import { DEAL_PROPOSAL_FIXTURES } from "./fixtures/dealProposals.js";
import { EXPECTED_IMPORT_FIXTURES } from "./fixtures/expectedImports.js";
import { EXPORT_AVAILABILITY_FIXTURES } from "./fixtures/exportAvailability.js";
import { PRODUCT_NAMES } from "./fixtures/productNames.js";

const HTTP_OK = 200;
const HTTP_CONFLICT = 409;
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const MIN_NEW_PASSWORD_LENGTH = 8;
const HTTP_NOT_FOUND = 404;
const HTTP_NO_CONTENT = 204;
const JSON_HEADERS = Object.freeze({ "Content-Type": "application/json" });
const API_PREFIX = "/api";
const SESSION_TOKEN_HEADER = "X-Session-Token";
const BEARER_PREFIX = "Bearer ";
const PUBLIC_ROUTES = Object.freeze(["POST /sign-in", "POST /sign-out", "GET /countries"]);
const ROUTES_WITHOUT_RENEWAL = Object.freeze(["POST /sign-in", "POST /sign-out", "POST /session/cookie"]);

/**
 * The fake server's data in the running test.
 *
 * @type {object | null}
 */
let currentState = null;

/**
 * The country the tests sign in as.
 *
 * @type {Readonly<{id: string, name: string}>}
 */
export const TEST_COUNTRY = Object.freeze({ id: "100", name: "Testland" });

/** The password the fake server accepts for every country. */
export const TEST_PASSWORD = "test password";

/** The message the fake server sends for a wrong country or password, like server_api. */
export const WRONG_CREDENTIALS_MESSAGE = "The country or the password is wrong.";

/** The message the fake server sends for a wrong current password, like server_api. */
export const WRONG_CURRENT_PASSWORD_MESSAGE = "The current password is wrong.";

/**
 * Returns the id the fake server gives a name in a list of names.
 *
 * @param {ReadonlyArray<string>} names - The names, in id order.
 * @param {string} name - One of the names.
 * @returns {string} Its id.
 */
const idOfName = (names, name) => String(names.indexOf(name) + 1);

/**
 * Lists the other countries of the deal fixtures, by name.
 *
 * @returns {string[]} The country names.
 */
const listOtherCountryNames = () => [...new Set(DEAL_PROPOSAL_FIXTURES.map((deal) => deal.countryName))].sort();

/**
 * Turns a deal fixture into a deal in the matcher's Deal shape.
 *
 * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal} deal - The fixture.
 * @param {ReadonlyArray<string>} countryNames - Names of the other countries, in id order.
 * @returns {object} The matcher deal.
 */
function toServerDeal(deal, countryNames) {
  const otherCountryId = idOfName(countryNames, deal.countryName);
  const isImport = deal.side === DEAL_SIDES.IMPORT;
  const importerApproved = isImport ? deal.isConfirmedByYou : deal.isConfirmedByThem;
  const exporterApproved = isImport ? deal.isConfirmedByThem : deal.isConfirmedByYou;
  return {
    id: deal.id,
    productId: idOfName(PRODUCT_NAMES, deal.productName),
    importerId: isImport ? TEST_COUNTRY.id : otherCountryId,
    exporterId: isImport ? otherCountryId : TEST_COUNTRY.id,
    amount: deal.amount,
    status: importerApproved && exporterApproved ? "approved" : "proposed",
    importerApproved,
    exporterApproved,
  };
}

/**
 * Builds the data the fake server starts each test with.
 *
 * @returns {object} Countries, their passwords, products, expected imports, products to export and deals.
 */
function createInitialState() {
  const countryNames = listOtherCountryNames();
  const countries = [TEST_COUNTRY, ...countryNames.map((name) => ({ id: idOfName(countryNames, name), name }))];
  return {
    countries,
    passwords: new Map(countries.map((country) => [country.id, TEST_PASSWORD])),
    products: PRODUCT_NAMES.map((name) => ({ id: idOfName(PRODUCT_NAMES, name), name })),
    expectedImports: EXPECTED_IMPORT_FIXTURES.map((item) => ({ ...item })),
    exportItems: EXPORT_AVAILABILITY_FIXTURES.map((item) => ({ ...item })),
    deals: DEAL_PROPOSAL_FIXTURES.map((deal) => toServerDeal(deal, countryNames)),
    cookieCountryId: null,
    sessionTokens: new Map(),
    nextTokenNumber: 1,
  };
}

/**
 * Issues a header token for a country.
 *
 * @param {object} state - The fake server's data.
 * @param {string} countryId - The signed-in country.
 * @returns {string} The token.
 */
function issueToken(state, countryId) {
  const token = `fake-token-${state.nextTokenNumber}`;
  state.nextTokenNumber += 1;
  state.sessionTokens.set(token, countryId);
  return token;
}

/**
 * Finds the session of a request: a valid header token first, then the cookie.
 *
 * @param {object} state - The fake server's data.
 * @param {Record<string, string>} headers - The request headers.
 * @returns {{countryId: string, transport: "header" | "cookie"} | null} The session, or null.
 */
function findSession(state, headers) {
  const authorization = headers.Authorization ?? "";
  const headerCountryId = authorization.startsWith(BEARER_PREFIX)
    ? state.sessionTokens.get(authorization.slice(BEARER_PREFIX.length))
    : undefined;
  if (headerCountryId !== undefined) {
    return { countryId: headerCountryId, transport: "header" };
  }
  return state.cookieCountryId === null ? null : { countryId: state.cookieCountryId, transport: "cookie" };
}

/**
 * Builds a JSON response.
 *
 * @param {number} status - HTTP status code.
 * @param {unknown} body - The value to send.
 * @returns {Response} The response.
 */
const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

/**
 * How each kind of total is kept on the fake server's items, like server_api's PUT /orders/total and PUT /offers/total.
 *
 * @type {Readonly<Record<"orders" | "offers", {items: string, field: string, minimumField: string, tooLowMessage: function(number): string}>>}
 */
const TOTAL_KINDS = Object.freeze({
  orders: {
    items: "expectedImports",
    field: "orderedAmount",
    minimumField: "receivedAmount",
    tooLowMessage: (minimum) => `The amount ordered can't be lower than the amount received (${minimum}).`,
  },
  offers: {
    items: "exportItems",
    field: "offeredAmount",
    minimumField: "orderedAmount",
    tooLowMessage: (minimum) => `The amount offered can't be lower than the ordered amount (${minimum}).`,
  },
});

/**
 * Sets the total ordered or offered amount of the item with the given product, never lowering it below its minimum.
 *
 * @param {object} state - The fake server's data.
 * @param {"orders" | "offers"} kind - Which total to set.
 * @param {{userId: string, productId: string, amount: number}} total - The country, product and new total.
 * @returns {Response} The new total, 400 for a total below the minimum, or 404 for an unknown product.
 */
function setTotal(state, kind, { userId, productId, amount }) {
  const { items, field, minimumField, tooLowMessage } = TOTAL_KINDS[kind];
  const item = state[items].find((candidate) => candidate.productId === productId);
  if (item === undefined) {
    return jsonResponse(HTTP_NOT_FOUND, { error: { code: "not_found", message: "No such product." } });
  }
  const minimumAmount = item[minimumField];
  if (amount < item[field] && amount < minimumAmount) {
    return jsonResponse(HTTP_BAD_REQUEST, { error: { code: "amount_too_low", message: tooLowMessage(minimumAmount) } });
  }
  item[field] = amount;
  return jsonResponse(HTTP_OK, { userId, productId, amount, minimumAmount, cancelledDealIds: [] });
}

/**
 * Deletes a deal that one side rejects, like the matcher does.
 *
 * @param {object[]} deals - The deals.
 * @param {string} dealId - The deal.
 * @param {string} userId - The rejecting country.
 * @returns {Response} The deal as it was rejected, 404 for an unknown deal, or 409 for an approved deal.
 */
function rejectDeal(deals, dealId, userId) {
  const index = deals.findIndex((candidate) => candidate.id === dealId);
  if (index === -1) {
    return jsonResponse(HTTP_NOT_FOUND, { error: { code: "not_found", message: "No such deal." } });
  }
  const deal = deals[index];
  if (deal.status !== "proposed") {
    return jsonResponse(HTTP_CONFLICT, { error: { code: "deal_not_proposed", message: "The deal is approved." } });
  }
  deals.splice(index, 1);
  return jsonResponse(HTTP_OK, { ...deal, status: "rejected", rejectedBy: userId });
}

/**
 * Records one side's approval of a deal.
 *
 * @param {object[]} deals - The deals.
 * @param {string} dealId - The deal.
 * @param {string} userId - The approving country.
 * @returns {Response} The deal after the approval, or 404 for an unknown deal.
 */
function approveDeal(deals, dealId, userId) {
  const deal = deals.find((candidate) => candidate.id === dealId);
  if (deal === undefined) {
    return jsonResponse(HTTP_NOT_FOUND, { error: { code: "not_found", message: "No such deal." } });
  }
  if (deal.importerId === userId) {
    deal.importerApproved = true;
  } else {
    deal.exporterApproved = true;
  }
  if (deal.importerApproved && deal.exporterApproved) {
    deal.status = "approved";
  }
  return jsonResponse(HTTP_OK, deal);
}

/**
 * Builds the 401 answer for a wrong password.
 *
 * @param {string} message - What was wrong.
 * @returns {Response} The response.
 */
const wrongCredentials = (message) => jsonResponse(HTTP_UNAUTHORIZED, { error: { code: "wrong_credentials", message } });

/**
 * Signs a country in when the password is the country's current one.
 *
 * @param {object} state - The fake server's data.
 * @param {{countryId: string, password: string}} credentials - The country and the password.
 * @returns {Response} The country, or 401 for a wrong country or password.
 */
function signIn(state, { countryId, password, useCookie }) {
  const country = state.countries.find((candidate) => candidate.id === countryId);
  if (country === undefined || state.passwords.get(countryId) !== password) {
    return wrongCredentials(WRONG_CREDENTIALS_MESSAGE);
  }
  state.cookieCountryId = useCookie ? country.id : null;
  const response = jsonResponse(HTTP_OK, country);
  if (!useCookie) {
    response.headers.set(SESSION_TOKEN_HEADER, issueToken(state, country.id));
  }
  return response;
}

/**
 * Returns the country of a session.
 *
 * @param {object} state - The fake server's data.
 * @param {{countryId: string}} session - The session.
 * @returns {object} The country.
 */
const countryOfSession = (state, session) => state.countries.find((country) => country.id === session.countryId);

/**
 * Moves a session into the cookie, like POST /session/cookie.
 *
 * @param {object} state - The fake server's data.
 * @param {{countryId: string}} session - The session.
 * @returns {Response} The country.
 */
function moveSessionToCookie(state, session) {
  state.cookieCountryId = session.countryId;
  return jsonResponse(HTTP_OK, countryOfSession(state, session));
}

/**
 * Clears the cookie, like POST /sign-out.
 *
 * @param {object} state - The fake server's data.
 * @returns {Response} An empty 204 response.
 */
function signOut(state) {
  state.cookieCountryId = null;
  return new Response(null, { status: HTTP_NO_CONTENT });
}

/** The 401 answer for a request without a valid session, like server_api. */
const sessionExpired = () =>
  jsonResponse(HTTP_UNAUTHORIZED, {
    error: { code: "session_expired", message: "Your session has expired. Please sign in again." },
  });

/**
 * Changes a country's password when the current one is right and the new one is long enough.
 *
 * @param {object} state - The fake server's data.
 * @param {object} country - The country.
 * @param {{currentPassword: string, newPassword: string}} passwords - Both passwords.
 * @returns {Response} The country, 400 for a short new password, or 401 for a wrong current password.
 */
function changePassword(state, country, { currentPassword, newPassword }) {
  if (newPassword.length < MIN_NEW_PASSWORD_LENGTH) {
    return jsonResponse(HTTP_BAD_REQUEST, { error: { code: "invalid_request", message: "newPassword is too short." } });
  }
  if (state.passwords.get(country.id) !== currentPassword) {
    return wrongCredentials(WRONG_CURRENT_PASSWORD_MESSAGE);
  }
  state.passwords.set(country.id, newPassword);
  return jsonResponse(HTTP_OK, country);
}

/**
 * Answers one request the way server_api would.
 *
 * @param {object} state - The fake server's data.
 * @param {string} method - HTTP method.
 * @param {string} path - Path after /api, without the query.
 * @param {any} body - The parsed JSON body, if any.
 * @param {{countryId: string} | null} session - The request's session, or null.
 * @returns {Response} The response.
 */
function answer(state, method, path, body, session) {
  if (session === null && !PUBLIC_ROUTES.includes(`${method} ${path}`)) {
    return sessionExpired();
  }
  const approveMatch = path.match(/^\/deals\/([^/]+)\/approve$/);
  const rejectMatch = path.match(/^\/deals\/([^/]+)\/reject$/);
  const routes = {
    "POST /sign-in": () => signIn(state, body),
    "POST /sign-out": () => signOut(state),
    "GET /session": () => jsonResponse(HTTP_OK, countryOfSession(state, session)),
    "POST /session/cookie": () => moveSessionToCookie(state, session),
    [`PUT /countries/${TEST_COUNTRY.id}/password`]: () => changePassword(state, TEST_COUNTRY, body),
    "GET /countries": () => jsonResponse(HTTP_OK, state.countries),
    "GET /products": () => jsonResponse(HTTP_OK, state.products),
    [`GET /countries/${TEST_COUNTRY.id}/expected-imports`]: () => jsonResponse(HTTP_OK, state.expectedImports),
    [`GET /countries/${TEST_COUNTRY.id}/export-availability`]: () => jsonResponse(HTTP_OK, state.exportItems),
    "GET /deals": () => jsonResponse(HTTP_OK, state.deals),
    "PUT /orders/total": () => setTotal(state, "orders", body),
    "PUT /offers/total": () => setTotal(state, "offers", body),
  };
  if (method === "POST" && approveMatch) {
    return approveDeal(state.deals, decodeURIComponent(approveMatch[1]), body.userId);
  }
  if (method === "POST" && rejectMatch) {
    return rejectDeal(state.deals, decodeURIComponent(rejectMatch[1]), body.userId);
  }
  const route = routes[`${method} ${path}`];
  return route ? route() : jsonResponse(HTTP_NOT_FOUND, { error: { code: "not_found", message: "No such route." } });
}

/**
 * Answers a request and renews a valid header token, as server_api does on every request.
 *
 * @param {object} state - The fake server's data.
 * @param {string} url - The request URL.
 * @param {RequestInit} options - The request's method, headers and body.
 * @returns {Response} The response.
 */
function handleRequest(state, url, options) {
  const { pathname } = new URL(url, "http://localhost");
  const method = options.method ?? "GET";
  const path = pathname.slice(API_PREFIX.length);
  const body = options.body === undefined ? undefined : JSON.parse(options.body);
  const session = findSession(state, options.headers ?? {});
  const response = answer(state, method, path, body, session);
  const isRenewed = session?.transport === "header" && !ROUTES_WITHOUT_RENEWAL.includes(`${method} ${path}`);
  if (isRenewed) {
    response.headers.set(SESSION_TOKEN_HEADER, issueToken(state, session.countryId));
  }
  return response;
}

/**
 * Replaces fetch with the fake server, starting from the fixtures.
 *
 * @returns {object} The fake server's data, which the app's requests change.
 */
export function installFakeServerApi() {
  const state = createInitialState();
  currentState = state;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, options = {}) => handleRequest(state, url, options)),
  );
  return state;
}

/**
 * Returns the data of the fake server the running test uses.
 *
 * @returns {object} The fake server's data, including the cookie's country (cookieCountryId) and the header tokens.
 */
export const getFakeServerState = () => currentState;

/**
 * Lets every session expire: the cookie and all header tokens stop being valid.
 */
export function expireSessions() {
  currentState.cookieCountryId = null;
  currentState.sessionTokens.clear();
}

/**
 * Gives the browser a session cookie for the test country, as if it signed in with cookies before a reload.
 */
export function startCookieSession() {
  currentState.cookieCountryId = TEST_COUNTRY.id;
}
