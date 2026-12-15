/**
 * @file Tests for storing the answer to the cookie consent notice: Accept for good, Decline until the tab is closed.
 */

import { describe, expect, it } from "vitest";
import { COOKIE_CONSENT, readCookieConsent, saveCookieConsent } from "./cookieConsent.js";

describe("cookie consent storage", () => {
  it("has no answer before the user gives one", () => {
    expect(readCookieConsent()).toBeNull();
  });

  it("keeps Accept in localStorage", () => {
    saveCookieConsent(COOKIE_CONSENT.ACCEPTED);

    expect(readCookieConsent()).toBe(COOKIE_CONSENT.ACCEPTED);
    expect(window.localStorage).toHaveLength(1);
    expect(window.sessionStorage).toHaveLength(0);
  });

  it("keeps Decline in sessionStorage only, so a new tab asks again", () => {
    saveCookieConsent(COOKIE_CONSENT.DECLINED);

    expect(readCookieConsent()).toBe(COOKIE_CONSENT.DECLINED);
    expect(window.localStorage).toHaveLength(0);
    window.sessionStorage.clear();
    expect(readCookieConsent()).toBeNull();
  });

  it("replaces an earlier answer", () => {
    saveCookieConsent(COOKIE_CONSENT.DECLINED);
    saveCookieConsent(COOKIE_CONSENT.ACCEPTED);
    expect(readCookieConsent()).toBe(COOKIE_CONSENT.ACCEPTED);
    expect(window.sessionStorage).toHaveLength(0);

    saveCookieConsent(COOKIE_CONSENT.DECLINED);
    expect(readCookieConsent()).toBe(COOKIE_CONSENT.DECLINED);
    expect(window.localStorage).toHaveLength(0);
  });
});
