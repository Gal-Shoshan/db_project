/**
 * @file Hook that reads the session from AuthProvider.
 */

import { useContext } from "react";
import { AuthContext } from "./AuthContext.js";

/**
 * The signed-in user, the session's state and the session actions.
 *
 * @typedef {object} AuthSession
 * @property {{countryId: string, countryName: string} | null} user - The signed-in country, or null.
 * @property {"cookie" | "memory" | null} sessionKind - Where the session token is kept, or null when signed out.
 * @property {boolean} hasExpired - True after the server said the session expired, until the next sign-in or sign-out.
 * @property {boolean} isRestoring - True while the page asks the server for the session of the cookie.
 * @property {function({id: string, name: string}): void} signIn - Starts the session of a country the server signed in.
 * @property {function(): Promise<void>} signOut - Ends the session and clears the cookie.
 * @property {function(): Promise<void>} moveSessionToCookie - Moves an in-memory session into a cookie.
 */

/**
 * Returns the signed-in user, the session's state and the session actions.
 *
 * @returns {AuthSession} The session.
 * @throws {Error} If called outside AuthProvider.
 */
export function useAuth() {
  const session = useContext(AuthContext);
  if (session === null) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return session;
}
