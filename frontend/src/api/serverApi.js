/**
 * @file Client of server_api: one function per request the web app makes.
 *
 * Requests go to /api on the app's own origin. In development Vite forwards
 * them to the server, and in Docker nginx does, so no server URL is built
 * into the app.
 *
 * The session token travels in one of two ways. After the user accepted
 * cookies, the server keeps it in an HttpOnly cookie that the browser sends by
 * itself. Otherwise this module keeps it in memory only, sends it in the
 * Authorization header and takes each renewed token from the X-Session-Token
 * response header, so a reload loses it.
 */

const API_BASE_PATH = "/api";
const JSON_HEADERS = Object.freeze({ "Content-Type": "application/json" });
const UNREADABLE_ERROR_MESSAGE = "The server could not be reached. Try again in a moment.";
const SESSION_TOKEN_HEADER = "X-Session-Token";
const SESSION_EXPIRED_CODE = "session_expired";
const HTTP_UNAUTHORIZED = 401;
const HTTP_NO_CONTENT = 204;

/**
 * The in-memory session: the token, and a generation that changes whenever the token is dropped.
 *
 * Note: a response to a request sent before the token was dropped must not
 * bring the old session back, so a renewed token is only kept while the
 * generation is the one the request started in.
 */
const memorySession = { token: null, generation: 0 };

/**
 * Called when the server says the session has expired.
 *
 * @type {function(): void}
 */
let handleSessionExpired = () => {};

/**
 * A request the server refused or could not answer.
 */
export class ServerApiError extends Error {
  /**
   * Creates the error.
   *
   * @param {string} message - What went wrong, for the user to read.
   * @param {number} status - HTTP status code, or 0 when there was no response.
   * @param {string | null} [code=null] - The server's error code, such as session_expired.
   */
  constructor(message, status, code = null) {
    super(message);
    this.name = "ServerApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Sets what happens when the server says the session has expired; AuthProvider uses it to return to the sign-in page.
 *
 * @param {(function(): void) | null} handler - The handler, or null to remove it.
 */
export function setSessionExpiredHandler(handler) {
  handleSessionExpired = handler ?? (() => {});
}

/**
 * Drops the in-memory session token, so later requests carry none.
 */
export function clearSessionToken() {
  memorySession.token = null;
  memorySession.generation += 1;
}

/**
 * Returns whether the session token is kept in memory, as it is after the user declined cookies.
 *
 * @returns {boolean} True while a token is held in memory.
 */
export const hasSessionToken = () => memorySession.token !== null;

/**
 * Reads the error code and message the server sent.
 *
 * @param {Response} response - A response with an error status.
 * @returns {Promise<{message: string, code: string | null}>} The server's message and code, or a general message.
 */
async function readError(response) {
  try {
    const body = await response.json();
    return { message: body?.error?.message ?? UNREADABLE_ERROR_MESSAGE, code: body?.error?.code ?? null };
  } catch {
    return { message: UNREADABLE_ERROR_MESSAGE, code: null };
  }
}

/**
 * Returns the request headers: JSON, and the in-memory token when there is one.
 *
 * @returns {Record<string, string>} The headers.
 */
function requestHeaders() {
  const token = memorySession.token;
  return token === null ? { ...JSON_HEADERS } : { ...JSON_HEADERS, Authorization: `Bearer ${token}` };
}

/**
 * Keeps a renewed token from a response, unless the session was dropped while the request ran.
 *
 * @param {Response} response - The response.
 * @param {number} generation - The session generation the request started in.
 */
function keepRenewedToken(response, generation) {
  const renewedToken = response.headers?.get(SESSION_TOKEN_HEADER);
  if (renewedToken && generation === memorySession.generation) {
    memorySession.token = renewedToken;
  }
}

/**
 * How one request reacts to an expired session.
 *
 * @typedef {object} RequestOptions
 * @property {boolean} [reportsExpiry=true] - Whether a session_expired answer calls the expiry handler; false for requests that are expected to find no session.
 */

/**
 * Sends one request to the server and returns its JSON body.
 *
 * @param {string} method - HTTP method.
 * @param {string} path - Path after /api, starting with a slash.
 * @param {unknown} [body] - Value to send as the JSON body, if any.
 * @param {RequestOptions} [options={}] - How the request reacts to an expired session.
 * @returns {Promise<any>} The parsed response body, or null for an empty one.
 * @throws {ServerApiError} If the server cannot be reached or answers with an error.
 */
async function request(method, path, body, { reportsExpiry = true } = {}) {
  const generation = memorySession.generation;
  let response;
  try {
    response = await fetch(`${API_BASE_PATH}${path}`, {
      method,
      headers: requestHeaders(),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ServerApiError(UNREADABLE_ERROR_MESSAGE, 0);
  }
  keepRenewedToken(response, generation);
  if (!response.ok) {
    const { message, code } = await readError(response);
    const isExpiredSession = response.status === HTTP_UNAUTHORIZED && code === SESSION_EXPIRED_CODE;
    if (isExpiredSession && reportsExpiry && generation === memorySession.generation) {
      handleSessionExpired();
    }
    throw new ServerApiError(message, response.status, code);
  }
  return response.status === HTTP_NO_CONTENT ? null : response.json();
}

/**
 * A country or a product as the server lists it.
 *
 * @typedef {object} NamedItem
 * @property {string} id - Identifier.
 * @property {string} name - Display name.
 */

/**
 * Lists the countries a user can sign in as.
 *
 * @returns {Promise<NamedItem[]>} The countries, by name.
 */
export const fetchCountries = () => request("GET", "/countries");

/**
 * Signs a country in: the server checks the password against the country's stored hash and starts a session.
 *
 * Any earlier in-memory token is dropped first. With useCookie the server
 * puts the new token in a cookie; without it, the token comes back in a
 * header and stays in memory.
 *
 * @param {{countryId: string, password: string, useCookie: boolean}} credentials - The country, the password as typed, and whether the user accepted cookies.
 * @returns {Promise<NamedItem>} The signed-in country.
 * @throws {ServerApiError} With status 401 when the country or the password is wrong.
 */
export function signInCountry({ countryId, password, useCookie }) {
  clearSessionToken();
  return request("POST", "/sign-in", { countryId, password, useCookie }, { reportsExpiry: false });
}

/**
 * Asks the server who is signed in, from the session cookie; used when the page loads.
 *
 * @returns {Promise<NamedItem>} The signed-in country.
 * @throws {ServerApiError} With status 401 when there is no valid session.
 */
export const fetchSession = () => request("GET", "/session", undefined, { reportsExpiry: false });

/**
 * Ends the session: drops the in-memory token and asks the server to clear the cookie.
 *
 * @returns {Promise<void>} Resolves once the server answered.
 * @throws {ServerApiError} If the server cannot be reached.
 */
export async function signOutSession() {
  clearSessionToken();
  await request("POST", "/sign-out", undefined, { reportsExpiry: false });
}

/**
 * Moves the in-memory session into a cookie, after the user accepted cookies while signed in.
 *
 * @returns {Promise<NamedItem>} The signed-in country.
 * @throws {ServerApiError} With status 401 when the session has expired.
 */
export async function moveSessionToCookie() {
  const country = await request("POST", "/session/cookie");
  clearSessionToken();
  return country;
}

/**
 * Changes a country's password: the server checks the current one, then stores the new one hashed.
 *
 * @param {string} countryId - The signed-in country.
 * @param {{currentPassword: string, newPassword: string}} passwords - Both passwords, as typed.
 * @returns {Promise<NamedItem>} The country whose password changed.
 * @throws {ServerApiError} With status 401 when the current password is wrong.
 */
export const changePassword = (countryId, { currentPassword, newPassword }) =>
  request("PUT", `/countries/${encodeURIComponent(countryId)}/password`, { currentPassword, newPassword });

/**
 * Lists every product.
 *
 * @returns {Promise<NamedItem[]>} The products, by name.
 */
export const fetchProducts = () => request("GET", "/products");

/**
 * Lists a country's expected imports.
 *
 * @param {string} countryId - The country.
 * @returns {Promise<import("@/features/expected-imports/expectedImports.js").ExpectedImport[]>} The expected imports.
 */
export const fetchExpectedImports = (countryId) =>
  request("GET", `/countries/${encodeURIComponent(countryId)}/expected-imports`);

/**
 * Lists the products a country can export.
 *
 * @param {string} countryId - The country.
 * @returns {Promise<import("@/features/export-availability/exportAvailability.js").ExportAvailability[]>} The products.
 */
export const fetchExportAvailability = (countryId) =>
  request("GET", `/countries/${encodeURIComponent(countryId)}/export-availability`);

/**
 * Lists this year's deals in which a country imports or exports.
 *
 * @param {string} countryId - The country.
 * @returns {Promise<object[]>} The deals, in the matcher's Deal shape.
 */
export const fetchDeals = (countryId) => request("GET", `/deals?userId=${encodeURIComponent(countryId)}`);

/**
 * Rejects a deal for one of its sides; the matcher deletes it and never proposes the same order and offer again.
 *
 * @param {string} dealId - The deal.
 * @param {string} countryId - The importer or the exporter of the deal.
 * @returns {Promise<object>} The deal as it was rejected.
 */
export const rejectDeal = (dealId, countryId) =>
  request("POST", `/deals/${encodeURIComponent(dealId)}/reject`, { userId: countryId });

/**
 * Sets a country's total amount ordered of a product, raising or lowering it; it cannot go below the amount received.
 *
 * @param {{countryId: string, productId: string, amount: number}} total - The importing country, the product and the new total.
 * @returns {Promise<{amount: number, minimumAmount: number, cancelledDealIds: string[]}>} The total after the change.
 * @throws {ServerApiError} With status 400 when the total is below the amount received.
 */
export const setOrderTotal = ({ countryId, productId, amount }) =>
  request("PUT", "/orders/total", { userId: countryId, productId, amount });

/**
 * Sets a country's total amount offered of a product, raising or lowering it; it cannot go below the ordered amount.
 *
 * @param {{countryId: string, productId: string, amount: number}} total - The exporting country, the product and the new total.
 * @returns {Promise<{amount: number, minimumAmount: number, cancelledDealIds: string[]}>} The total after the change.
 * @throws {ServerApiError} With status 400 when the total is below the ordered amount.
 */
export const setOfferTotal = ({ countryId, productId, amount }) =>
  request("PUT", "/offers/total", { userId: countryId, productId, amount });

/**
 * Approves a deal for one of its sides.
 *
 * @param {string} dealId - The deal.
 * @param {string} countryId - The importer or the exporter of the deal.
 * @returns {Promise<object>} The deal after the approval.
 */
export const approveDeal = (dealId, countryId) =>
  request("POST", `/deals/${encodeURIComponent(dealId)}/approve`, { userId: countryId });
