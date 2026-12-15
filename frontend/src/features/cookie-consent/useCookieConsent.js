/**
 * @file Hook that reads the user's cookie consent from CookieConsentProvider.
 */

import { useContext } from "react";
import { CookieConsentContext } from "./CookieConsentContext.js";

/**
 * The user's answer to the cookie consent notice.
 *
 * @typedef {object} CookieConsentState
 * @property {"accepted" | "declined" | null} consent - The answer, or null before the user answers.
 * @property {function("accepted" | "declined"): void} answerConsent - Stores the answer and applies it to the page.
 */

/**
 * Returns the user's cookie consent and the answerConsent action.
 *
 * @returns {CookieConsentState} The consent.
 * @throws {Error} If called outside CookieConsentProvider.
 */
export function useCookieConsent() {
  const state = useContext(CookieConsentContext);
  if (state === null) {
    throw new Error("useCookieConsent must be used inside CookieConsentProvider.");
  }
  return state;
}
