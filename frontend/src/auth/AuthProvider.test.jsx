/**
 * @file Tests for the session: the cookie after Accept, the in-memory token after Decline, restoring on reload, renewal and expiry.
 */

import { cleanup, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { clearSessionToken } from "@/api/serverApi.js";
import { ROUTES } from "@/routes/paths.js";
import { expireSessions, getFakeServerState, startCookieSession, TEST_COUNTRY } from "@/test/fakeServerApi.js";
import { renderApp } from "@/test/renderApp.jsx";
import { signInThroughForm } from "@/test/signInThroughForm.js";

const SESSION_EXPIRED_MESSAGE = "Your session has expired. Please sign in again.";

/**
 * Renders the app again from scratch with an empty page memory, as a page reload does.
 *
 * @param {string} path - URL path to load.
 * @returns {{user: import("@testing-library/user-event").UserEvent}} A user-event session.
 */
function reload(path) {
  cleanup();
  clearSessionToken();
  return renderApp(path);
}

/**
 * Answers the cookie consent notice.
 *
 * @param {import("@testing-library/user-event").UserEvent} user - User-event session.
 * @param {"Accept" | "Decline"} answer - The button to press.
 * @returns {Promise<void>}
 */
const answerNotice = (user, answer) =>
  user.click(within(screen.getByRole("region", { name: "Cookies" })).getByRole("button", { name: answer }));

/**
 * Returns the Authorization headers of the requests made so far, after the sign-in.
 *
 * @returns {Array<string | undefined>} One header per request.
 */
function authorizationsAfterSignIn() {
  const calls = fetch.mock.calls;
  const signInIndex = calls.findIndex(([url]) => String(url).endsWith("/sign-in"));
  return calls.slice(signInIndex + 1).map(([, options]) => options?.headers?.Authorization);
}

describe("Session", () => {
  it("restores the session from the cookie when the page loads", async () => {
    window.localStorage.setItem("db-project.cookie-consent", "accepted");
    startCookieSession();

    renderApp(ROUTES.sellExportAvailability);

    expect(await screen.findByRole("heading", { level: 1, name: "Export Availability" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Cookies" })).not.toBeInTheDocument();
  });

  it("uses a cookie after Accept, so a reload keeps the user signed in", async () => {
    const { user } = renderApp(ROUTES.signIn);
    await answerNotice(user, "Accept");

    await signInThroughForm(user);

    const signInCall = fetch.mock.calls.find(([url]) => String(url).endsWith("/sign-in"));
    expect(JSON.parse(signInCall[1].body).useCookie).toBe(true);
    expect(getFakeServerState().cookieCountryId).toBe(TEST_COUNTRY.id);
    expect(authorizationsAfterSignIn().every((header) => header === undefined)).toBe(true);
    reload(ROUTES.sellExportAvailability);
    expect(await screen.findByRole("heading", { level: 1, name: "Export Availability" })).toBeInTheDocument();
  });

  it("keeps the token in memory after Decline, so no cookie is set and a reload signs the user out", async () => {
    const { user } = renderApp(ROUTES.signIn);
    await answerNotice(user, "Decline");

    await signInThroughForm(user);

    expect(getFakeServerState().cookieCountryId).toBeNull();
    const authorizations = authorizationsAfterSignIn();
    expect(authorizations.length).toBeGreaterThan(0);
    expect(authorizations.every((header) => /^Bearer fake-token-\d+$/.test(header))).toBe(true);
    expect(window.localStorage).toHaveLength(0);
    reload(ROUTES.sellExportAvailability);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sign in");
  });

  it("sends the renewed token the server returns", async () => {
    const { user } = renderApp(ROUTES.signIn);
    await signInThroughForm(user);
    const firstToken = getFakeServerState().sessionTokens.keys().next().value;

    await user.click(within(screen.getByRole("navigation", { name: "Personal area" })).getByRole("radio", { name: "Import" }));
    await screen.findByRole("heading", { level: 1, name: "Expected Import" });

    expect(authorizationsAfterSignIn().at(-1)).not.toBe(`Bearer ${firstToken}`);
  });

  it("returns to the sign-in page with a message when the session has expired", async () => {
    const { user } = renderApp(ROUTES.signIn);
    await signInThroughForm(user);
    expireSessions();

    await user.click(within(screen.getByRole("navigation", { name: "Personal area" })).getByRole("radio", { name: "Import" }));

    expect(await screen.findByText(SESSION_EXPIRED_MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sign in");
    expect(screen.queryByRole("navigation", { name: "Personal area" })).not.toBeInTheDocument();
  });

  it("clears the cookie on log out", async () => {
    window.localStorage.setItem("db-project.cookie-consent", "accepted");
    startCookieSession();
    const { user } = renderApp(ROUTES.sellExportAvailability);
    await screen.findByRole("heading", { level: 1, name: "Export Availability" });

    await user.click(within(screen.getByRole("navigation", { name: "Personal area" })).getByRole("button", { name: "Log out" }));

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sign in");
    expect(getFakeServerState().cookieCountryId).toBeNull();
  });
});
