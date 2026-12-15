/**
 * @file Express middleware that reads, renews and requires the session token, and helpers that send it in a cookie or a header.
 *
 * A browser that accepted cookies holds the token in an HttpOnly cookie. One
 * that declined sends it in the Authorization header and gets each renewed
 * token back in the X-Session-Token response header.
 */

import { ERROR_CODES, MatcherError } from "../errors.js";

/** Name of the cookie that holds the session token. */
export const SESSION_COOKIE_NAME = "session";

/** Response header that carries a new token to a browser that keeps it in memory. */
export const SESSION_TOKEN_HEADER = "X-Session-Token";

/**
 * Where a request carried its token, which is also where the renewed token goes.
 *
 * @type {Readonly<{COOKIE: "cookie", HEADER: "header"}>}
 */
export const SESSION_TRANSPORTS = Object.freeze({ COOKIE: "cookie", HEADER: "header" });

const BEARER_PREFIX = "Bearer ";
const COOKIE_SEPARATOR = ";";
const COOKIE_NAME_SEPARATOR = "=";
const SET_COOKIE_HEADER = "Set-Cookie";
const SESSION_EXPIRED_MESSAGE = "Your session has expired. Please sign in again.";

/**
 * The session of a request with a valid token.
 *
 * @typedef {object} RequestSession
 * @property {string} countryId - The signed-in country.
 * @property {"cookie" | "header"} transport - Where the token came from.
 */

/**
 * A token found in a request.
 *
 * @typedef {object} FoundToken
 * @property {string} token - The token as sent.
 * @property {"cookie" | "header"} transport - Where it came from.
 */

/**
 * Returns the value of one cookie of the request.
 *
 * @param {import("express").Request} request - The request.
 * @param {string} name - Name of the cookie.
 * @returns {string | undefined} The value, or undefined when the request has no such cookie.
 */
function readCookie(request, name) {
  const cookies = (request.headers.cookie ?? "").split(COOKIE_SEPARATOR);
  for (const cookie of cookies) {
    const separatorIndex = cookie.indexOf(COOKIE_NAME_SEPARATOR);
    if (separatorIndex !== -1 && cookie.slice(0, separatorIndex).trim() === name) {
      return cookie.slice(separatorIndex + 1).trim();
    }
  }
  return undefined;
}

/**
 * Finds the session token of a request: first in the Authorization header, then in the cookie.
 *
 * @param {import("express").Request} request - The request.
 * @returns {FoundToken | null} The token and where it was, or null when there is none.
 */
function findToken(request) {
  const authorization = request.get("Authorization") ?? "";
  if (authorization.startsWith(BEARER_PREFIX)) {
    return { token: authorization.slice(BEARER_PREFIX.length).trim(), transport: SESSION_TRANSPORTS.HEADER };
  }
  const cookieToken = readCookie(request, SESSION_COOKIE_NAME);
  return cookieToken ? { token: cookieToken, transport: SESSION_TRANSPORTS.COOKIE } : null;
}

/**
 * Removes the session cookie that the response already sets, so a later one replaces it instead of following it.
 *
 * @param {import("express").Response} response - The response.
 * @returns {void}
 */
function removeSessionSetCookie(response) {
  const setCookies = [response.getHeader(SET_COOKIE_HEADER) ?? []].flat();
  const otherCookies = setCookies.filter((cookie) => !String(cookie).startsWith(`${SESSION_COOKIE_NAME}=`));
  response.removeHeader(SET_COOKIE_HEADER);
  if (otherCookies.length > 0) {
    response.setHeader(SET_COOKIE_HEADER, otherCookies);
  }
}

/**
 * Returns the attributes the session cookie is set and cleared with.
 *
 * @param {import("express").Request} request - The request; Secure is added when it came over HTTPS.
 * @returns {import("express").CookieOptions} The attributes.
 */
const cookieAttributes = (request) => ({ httpOnly: true, sameSite: "strict", path: "/", secure: request.secure });

/**
 * Sends a new token in the session cookie, with the token's lifetime, and no token header.
 *
 * @param {import("express").Request} request - The request.
 * @param {import("express").Response} response - The response.
 * @param {import("../services/sessionTokens.js").SessionTokens} sessions - The token service.
 * @param {string} countryId - The signed-in country.
 * @returns {void}
 */
export function sendSessionCookie(request, response, sessions, countryId) {
  removeSessionSetCookie(response);
  response.removeHeader(SESSION_TOKEN_HEADER);
  response.cookie(SESSION_COOKIE_NAME, sessions.issue(countryId).token, {
    ...cookieAttributes(request),
    maxAge: sessions.lifetimeMs,
  });
}

/**
 * Sends a new token in the X-Session-Token header and clears the session cookie.
 *
 * @param {import("express").Request} request - The request.
 * @param {import("express").Response} response - The response.
 * @param {import("../services/sessionTokens.js").SessionTokens} sessions - The token service.
 * @param {string} countryId - The signed-in country.
 * @returns {void}
 */
export function sendSessionHeader(request, response, sessions, countryId) {
  clearSessionCookie(request, response);
  response.set(SESSION_TOKEN_HEADER, sessions.issue(countryId).token);
}

/**
 * Clears the session cookie and drops any token the response would send.
 *
 * @param {import("express").Request} request - The request.
 * @param {import("express").Response} response - The response.
 * @returns {void}
 */
export function clearSessionCookie(request, response) {
  removeSessionSetCookie(response);
  response.removeHeader(SESSION_TOKEN_HEADER);
  if (readCookie(request, SESSION_COOKIE_NAME) !== undefined) {
    response.clearCookie(SESSION_COOKIE_NAME, cookieAttributes(request));
  }
}

/**
 * Builds the middleware that reads the session token of every request and renews a valid one.
 *
 * A valid token gets a new one, valid for the full lifetime from now, sent
 * the same way it came. An expired, forged or malformed token is ignored and
 * never renewed, so the request has no session.
 *
 * @param {import("../services/sessionTokens.js").SessionTokens} sessions - The token service.
 * @returns {import("express").RequestHandler} The middleware; it sets request.session for a valid token.
 */
export function createSessionReader(sessions) {
  return (request, response, next) => {
    const found = findToken(request);
    const claims = found === null ? null : sessions.verify(found.token);
    if (claims !== null) {
      request.session = { countryId: claims.countryId, transport: found.transport };
      const send = found.transport === SESSION_TRANSPORTS.COOKIE ? sendSessionCookie : sendRenewedHeader;
      send(request, response, sessions, claims.countryId);
    }
    next();
  };
}

/**
 * Sends a renewed token in the X-Session-Token header, leaving any cookie alone.
 *
 * @param {import("express").Request} request - The request.
 * @param {import("express").Response} response - The response.
 * @param {import("../services/sessionTokens.js").SessionTokens} sessions - The token service.
 * @param {string} countryId - The signed-in country.
 * @returns {void}
 */
function sendRenewedHeader(request, response, sessions, countryId) {
  response.set(SESSION_TOKEN_HEADER, sessions.issue(countryId).token);
}

/**
 * Refuses a request that has no valid session.
 *
 * @param {import("express").Request} request - The request.
 * @param {import("express").Response} _response - Unused.
 * @param {import("express").NextFunction} next - Passes the request on.
 * @returns {void}
 * @throws {MatcherError} With the code session_expired when the token is missing, invalid or expired.
 */
export function requireSession(request, _response, next) {
  if (request.session === undefined) {
    throw new MatcherError(ERROR_CODES.SESSION_EXPIRED, SESSION_EXPIRED_MESSAGE);
  }
  next();
}

/**
 * Returns the signed-in country, refusing a request that names another one.
 *
 * @param {import("express").Request} request - A request with a session.
 * @param {string | undefined} [namedCountryId] - The country id the request sent, if any.
 * @returns {string} The signed-in country.
 * @throws {MatcherError} With the code not_your_country when the named country is not the signed-in one.
 */
export function requireOwnCountry(request, namedCountryId) {
  const { countryId } = request.session;
  if (namedCountryId !== undefined && namedCountryId !== countryId) {
    throw new MatcherError(
      ERROR_CODES.NOT_YOUR_COUNTRY,
      `The request names the country ${namedCountryId}, but the session is for the country ${countryId}.`,
    );
  }
  return countryId;
}
