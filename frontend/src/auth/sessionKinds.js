/**
 * @file Where the session token is kept: in the HttpOnly cookie, or in the page's memory.
 */

/**
 * Where the session token is kept.
 *
 * @type {Readonly<{COOKIE: "cookie", MEMORY: "memory"}>}
 */
export const SESSION_KINDS = Object.freeze({ COOKIE: "cookie", MEMORY: "memory" });
