/**
 * @file Provider that holds the user's answer to the cookie consent notice for the whole application.
 */

import { useCallback, useMemo, useState } from "react";
import { readCookieConsent, saveCookieConsent } from "./cookieConsent.js";
import { CookieConsentContext } from "./CookieConsentContext.js";

/**
 * Provides the stored cookie consent, read once when the page loads, and the action that answers the notice.
 *
 * @param {object} props - Provider props.
 * @param {import("react").ReactNode} props.children - The part of the app that can use the consent.
 * @returns {JSX.Element} The provider.
 */
export default function CookieConsentProvider({ children }) {
  const [consent, setConsent] = useState(readCookieConsent);

  /**
   * Stores the answer and applies it to the page.
   *
   * @param {"accepted" | "declined"} answer - The user's answer.
   */
  const answerConsent = useCallback((answer) => {
    saveCookieConsent(answer);
    setConsent(answer);
  }, []);

  const state = useMemo(() => ({ consent, answerConsent }), [consent, answerConsent]);

  return <CookieConsentContext value={state}>{children}</CookieConsentContext>;
}
