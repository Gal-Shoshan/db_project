/**
 * @file Reads and stores the user's answer to the cookie consent notice.
 *
 * Accept is kept in localStorage, so the notice does not come back. Decline
 * is kept in sessionStorage, so it lasts until the tab is closed and the next
 * visit asks again. Only the answer is stored, never a token.
 */

/**
 * The answers the user can give.
 *
 * @type {Readonly<{ACCEPTED: "accepted", DECLINED: "declined"}>}
 */
export const COOKIE_CONSENT = Object.freeze({ ACCEPTED: "accepted", DECLINED: "declined" });

const STORAGE_KEY = "db-project.cookie-consent";

/**
 * Reads one storage, treating a storage the browser blocks as empty.
 *
 * @param {function(): Storage} getStorage - Returns the storage.
 * @returns {string | null} The stored answer, or null.
 */
function readStorage(getStorage) {
  try {
    return getStorage().getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Returns the user's answer to the notice.
 *
 * @returns {"accepted" | "declined" | null} The answer, or null when the user has not answered yet (in this tab, for Decline).
 */
export function readCookieConsent() {
  if (readStorage(() => window.localStorage) === COOKIE_CONSENT.ACCEPTED) {
    return COOKIE_CONSENT.ACCEPTED;
  }
  return readStorage(() => window.sessionStorage) === COOKIE_CONSENT.DECLINED ? COOKIE_CONSENT.DECLINED : null;
}

/**
 * Stores the user's answer: Accept for good, Decline until the tab is closed.
 *
 * Note: the answer still applies to the open page when the browser blocks
 * storage; it is only not remembered.
 *
 * @param {"accepted" | "declined"} answer - The answer.
 */
export function saveCookieConsent(answer) {
  const isAccepted = answer === COOKIE_CONSENT.ACCEPTED;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.sessionStorage.removeItem(STORAGE_KEY);
    const storage = isAccepted ? window.localStorage : window.sessionStorage;
    storage.setItem(STORAGE_KEY, answer);
  } catch {
    return;
  }
}
