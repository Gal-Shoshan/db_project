/**
 * @file Provider that holds the signed-in user and the session's state for the whole application.
 *
 * The server keeps the session in a signed token that lasts 5 minutes and is
 * renewed by every request. After the user accepted cookies the token is in
 * an HttpOnly cookie, so a reload restores the session by asking the server
 * who is signed in. Otherwise the token is kept in memory only, and a reload
 * starts signed out. When the server says the token has expired, the session
 * ends and is marked as expired, so RequireAuth opens the sign-in page with a
 * message.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  clearSessionToken,
  fetchSession,
  hasSessionToken,
  moveSessionToCookie as moveSessionToCookieOnServer,
  setSessionExpiredHandler,
  signOutSession,
} from "@/api/serverApi.js";
import { COOKIE_CONSENT } from "@/features/cookie-consent/cookieConsent.js";
import { useCookieConsent } from "@/features/cookie-consent/useCookieConsent.js";
import { AuthContext } from "./AuthContext.js";
import { SESSION_KINDS } from "./sessionKinds.js";

/**
 * Builds the session of a signed-in country, noting where its token is kept.
 *
 * @param {{id: string, name: string}} country - The signed-in country.
 * @returns {{user: {countryId: string, countryName: string}, kind: "cookie" | "memory"}} The session.
 */
const sessionOf = (country) => ({
  user: { countryId: country.id, countryName: country.name },
  kind: hasSessionToken() ? SESSION_KINDS.MEMORY : SESSION_KINDS.COOKIE,
});

/**
 * Provides the signed-in user, the session's state and the session actions to everything inside it.
 *
 * Only a user who accepted cookies can have a session cookie, so the server
 * is asked to restore a session only then.
 *
 * @param {object} props - Provider props.
 * @param {import("react").ReactNode} props.children - The part of the app that can use the session.
 * @returns {JSX.Element} The provider.
 */
export default function AuthProvider({ children }) {
  const { consent } = useCookieConsent();
  const [session, setSession] = useState(null);
  const [hasExpired, setHasExpired] = useState(false);
  const [isRestoring, setIsRestoring] = useState(() => consent === COOKIE_CONSENT.ACCEPTED);

  useEffect(() => {
    if (!isRestoring) {
      return undefined;
    }
    let isCurrent = true;
    fetchSession()
      .then((country) => isCurrent && setSession(sessionOf(country)))
      .catch(() => undefined)
      .finally(() => isCurrent && setIsRestoring(false));
    return () => {
      isCurrent = false;
    };
  }, [isRestoring]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      clearSessionToken();
      setSession(null);
      setHasExpired(true);
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  /**
   * Starts a session for the country the server just signed in.
   *
   * @param {{id: string, name: string}} country - Country the user signed in as and acts for.
   */
  const signIn = useCallback((country) => {
    setSession(sessionOf(country));
    setHasExpired(false);
  }, []);

  /**
   * Ends the current session at once, then asks the server to clear the cookie.
   *
   * @returns {Promise<void>} Resolves once the server answered, or could not be reached.
   */
  const signOut = useCallback(async () => {
    setSession(null);
    setHasExpired(false);
    try {
      await signOutSession();
    } catch {
      return;
    }
  }, []);

  /**
   * Moves the current in-memory session into a cookie, after the user accepted cookies while signed in.
   *
   * @returns {Promise<void>} Resolves once the session is in the cookie.
   * @throws {import("@/api/serverApi.js").ServerApiError} If the session has expired or the server cannot be reached.
   */
  const moveSessionToCookie = useCallback(async () => {
    const country = await moveSessionToCookieOnServer();
    setSession(sessionOf(country));
  }, []);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      sessionKind: session?.kind ?? null,
      hasExpired,
      isRestoring,
      signIn,
      signOut,
      moveSessionToCookie,
    }),
    [session, hasExpired, isRestoring, signIn, signOut, moveSessionToCookie],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
