/**
 * @file Tests for the cookie consent notice: when it shows, what Accept and Decline do, and that it works with the keyboard without blocking the page.
 */

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ROUTES } from "@/routes/paths.js";
import { getFakeServerState } from "@/test/fakeServerApi.js";
import { renderApp } from "@/test/renderApp.jsx";
import { signInThroughForm } from "@/test/signInThroughForm.js";

/**
 * Returns the notice, or null when it is not shown.
 *
 * @returns {HTMLElement | null} The notice's region.
 */
const queryNotice = () => screen.queryByRole("region", { name: "Cookies" });

/**
 * Renders the app again from scratch, as a page reload does.
 *
 * @param {string} path - URL path to load.
 * @returns {{user: import("@testing-library/user-event").UserEvent}} A user-event session.
 */
function reload(path) {
  cleanup();
  return renderApp(path);
}

describe("CookieConsentNotice", () => {
  it("asks about the cookie in one sentence, with Accept and Decline, before the user answers", () => {
    renderApp(ROUTES.home);
    const notice = queryNotice();

    expect(notice).toHaveAccessibleDescription(/cookie .*keep you signed in/i);
    expect(within(notice).getAllByRole("button").map((button) => button.textContent)).toEqual(["Decline", "Accept"]);
    expect(screen.getByRole("main")).not.toContainElement(notice);
  });

  it("does not block the page", async () => {
    const { user } = renderApp(ROUTES.home);

    await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Sign in" }));

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sign in");
    expect(queryNotice()).toBeInTheDocument();
  });

  it("remembers Accept, so the notice does not come back", async () => {
    const { user } = renderApp(ROUTES.home);

    await user.click(within(queryNotice()).getByRole("button", { name: "Accept" }));

    expect(queryNotice()).not.toBeInTheDocument();
    reload(ROUTES.home);
    expect(queryNotice()).not.toBeInTheDocument();
  });

  it("remembers Decline until the tab is closed", async () => {
    const { user } = renderApp(ROUTES.home);

    await user.click(within(queryNotice()).getByRole("button", { name: "Decline" }));

    expect(queryNotice()).not.toBeInTheDocument();
    reload(ROUTES.home);
    expect(queryNotice()).not.toBeInTheDocument();
    window.sessionStorage.clear();
    reload(ROUTES.home);
    expect(queryNotice()).toBeInTheDocument();
  });

  it("can be answered with the keyboard, and then gives focus to the page", async () => {
    const { user } = renderApp(ROUTES.home);
    const acceptButton = within(queryNotice()).getByRole("button", { name: "Accept" });

    for (let step = 0; step < 10 && document.activeElement !== acceptButton; step += 1) {
      await user.tab();
    }
    expect(acceptButton).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(queryNotice()).not.toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("never takes focus by itself", () => {
    renderApp(ROUTES.home);

    expect(queryNotice()).not.toContainElement(document.activeElement);
  });

  it("moves the session of a user who accepts after signing in into a cookie", async () => {
    const { user } = renderApp(ROUTES.signIn);
    await signInThroughForm(user);
    expect(getFakeServerState().cookieCountryId).toBeNull();

    await user.click(within(queryNotice()).getByRole("button", { name: "Accept" }));

    await waitFor(() => expect(queryNotice()).not.toBeInTheDocument());
    expect(getFakeServerState().cookieCountryId).not.toBeNull();
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith("/session/cookie"))).toBe(true);
  });
});
