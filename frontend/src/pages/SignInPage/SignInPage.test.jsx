/**
 * @file Tests for the sign-in form: a country picked from a list that narrows as the user types, a password the server checks, and nothing else.
 */

import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ROUTES } from "@/routes/paths.js";
import { TEST_COUNTRY, TEST_PASSWORD, WRONG_CREDENTIALS_MESSAGE } from "@/test/fakeServerApi.js";
import { renderApp } from "@/test/renderApp.jsx";
import { pickCountry } from "@/test/signInThroughForm.js";

/**
 * Returns the main heading of the current page.
 *
 * @returns {HTMLElement} The level-one heading.
 */
const pageHeading = () => screen.getByRole("heading", { level: 1 });

/**
 * Returns the country box.
 *
 * @returns {HTMLElement} The combo box.
 */
const countryBox = () => screen.getByRole("combobox", { name: "Country" });

/**
 * Returns the names in the open country list.
 *
 * @returns {string[]} The option names, in display order.
 */
const shownCountryNames = () =>
  within(screen.getByRole("listbox", { name: "Country" }))
    .queryAllByRole("option")
    .map((option) => option.textContent);

/**
 * Renders the sign-in page and waits for the country list.
 *
 * @returns {Promise<{user: import("@testing-library/user-event").UserEvent}>} The user-event session.
 */
async function renderSignInPage() {
  const result = renderApp(ROUTES.signIn);
  await screen.findByRole("option", { name: TEST_COUNTRY.name, hidden: true });
  return result;
}

describe("SignInPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("has only a country box and a password field", async () => {
    await renderSignInPage();
    const form = document.querySelector("form");

    expect(countryBox()).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(form.querySelectorAll("input, select, textarea")).toHaveLength(2);
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument();
    expect(countryBox()).toHaveAccessibleDescription(/The country you import and export for/);
  });

  it("lists every country from the server when the box gets focus", async () => {
    const { user } = await renderSignInPage();

    await user.click(countryBox());

    expect(countryBox()).toHaveAttribute("aria-expanded", "true");
    expect(shownCountryNames()).toContain(TEST_COUNTRY.name);
    expect(shownCountryNames().length).toBeGreaterThan(1);
  });

  it("shows only the countries whose name starts with the typed text, ignoring case", async () => {
    const { user } = await renderSignInPage();

    await user.type(countryBox(), "tEs");
    expect(shownCountryNames()).toEqual([TEST_COUNTRY.name]);

    await user.clear(countryBox());
    await user.type(countryBox(), "stland");
    expect(shownCountryNames()).toEqual([]);
    expect(screen.getByText("No country starts with that text.")).toBeInTheDocument();
  });

  it("puts the picked country in the box, with the keyboard too", async () => {
    const { user } = await renderSignInPage();

    await pickCountry(user, "te", TEST_COUNTRY.name);
    expect(countryBox()).toHaveValue(TEST_COUNTRY.name);
    expect(countryBox()).toHaveAttribute("aria-expanded", "false");

    await user.clear(countryBox());
    await user.type(countryBox(), "TES");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(countryBox()).toHaveValue(TEST_COUNTRY.name);
    expect(pageHeading()).toHaveTextContent("Sign in");
  });

  it("flags both fields when they are empty", async () => {
    const { user } = await renderSignInPage();

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(pageHeading()).toHaveTextContent("Sign in");
    expect(countryBox()).toHaveAccessibleDescription(/Choose your country\./);
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Enter your password.");
  });

  it("refuses text that is not a country in the list", async () => {
    const { user } = await renderSignInPage();

    await user.type(countryBox(), "Testlandia");
    await user.type(screen.getByLabelText("Password"), TEST_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(pageHeading()).toHaveTextContent("Sign in");
    expect(countryBox()).toHaveAccessibleDescription(/Choose a country from the list\./);
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith("/sign-in"))).toBe(false);
  });

  it("rejects a wrong password and stays on the page", async () => {
    const { user } = await renderSignInPage();

    await pickCountry(user, "te", TEST_COUNTRY.name);
    await user.type(screen.getByLabelText("Password"), "not the password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText(WRONG_CREDENTIALS_MESSAGE)).toBeInTheDocument();
    expect(pageHeading()).toHaveTextContent("Sign in");
  });

  it("sends the country and the password to the server and opens the personal area", async () => {
    const { user } = await renderSignInPage();

    await pickCountry(user, "te", TEST_COUNTRY.name);
    await user.type(screen.getByLabelText("Password"), TEST_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Export Availability" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Personal area" })).toBeInTheDocument();
    const signInCall = fetch.mock.calls.find(([url]) => String(url).endsWith("/sign-in"));
    expect(JSON.parse(signInCall[1].body)).toEqual({ countryId: TEST_COUNTRY.id, password: TEST_PASSWORD, useCookie: false });
  });

  it("accepts a country name typed in full in any case", async () => {
    const { user } = await renderSignInPage();

    await user.type(countryBox(), TEST_COUNTRY.name.toUpperCase());
    await user.type(screen.getByLabelText("Password"), TEST_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("navigation", { name: "Personal area" })).toBeInTheDocument();
  });

  it("has a show/hide button in the password box that never submits the form", async () => {
    const { user } = await renderSignInPage();

    await user.type(screen.getByLabelText("Password"), TEST_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Show password" }));

    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Password")).toHaveValue(TEST_PASSWORD);
    expect(screen.getByRole("button", { name: "Hide password" })).toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith("/sign-in"))).toBe(false);
    expect(pageHeading()).toHaveTextContent("Sign in");
  });

  it("says when the country list could not be loaded", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    renderApp(ROUTES.signIn);

    expect(await screen.findByText(/The countries could not be loaded/)).toBeInTheDocument();
  });

  it("stores nothing in browser storage", async () => {
    const { user } = await renderSignInPage();

    await pickCountry(user, "te", TEST_COUNTRY.name);
    await user.type(screen.getByLabelText("Password"), TEST_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("navigation", { name: "Personal area" });

    expect(window.sessionStorage).toHaveLength(0);
    expect(window.localStorage).toHaveLength(0);
  });
});
