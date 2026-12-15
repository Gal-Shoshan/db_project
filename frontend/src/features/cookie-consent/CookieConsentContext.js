/**
 * @file React context that carries the user's answer to the cookie consent notice and the action that stores it.
 */

import { createContext } from "react";

/**
 * Context value: the answer and its action, or null outside CookieConsentProvider.
 *
 * @type {import("react").Context<import("./useCookieConsent.js").CookieConsentState | null>}
 */
export const CookieConsentContext = createContext(null);
