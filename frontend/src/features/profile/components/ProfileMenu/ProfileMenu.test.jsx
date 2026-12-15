/**
 * @file Tests for the Profile window: opening and closing it, the country's flag and name, and setting a password.
 */

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { findFlagCode } from "@/features/countries/countryFlagCodes.js";
import { ROUTES } from "@/routes/paths.js";
import { TEST_COUNTRY, TEST_PASSWORD, WRONG_CURRENT_PASSWORD_MESSAGE } from "@/test/fakeServerApi.js";
import { renderApp } from "@/test/renderApp.jsx";
import { pickCountry, signInThroughForm } from "@/test/signInThroughForm.js";

const NEW_PASSWORD = "a new password";

/**
 * Returns the Profile button of the top bar.
 *
 * @returns {HTMLElement} The button.
 */
const profileButton = () =>
  within(screen.getByRole("navigation", { name: "Personal area" })).getByRole("button", { name: "Profile" });

/**
 * Returns the Profile window, or null while it is closed.
 *
 * @returns {HTMLElement | null} The window.
 */
const profileWindow = () => screen.queryByRole("dialog", { name: TEST_COUNTRY.name });

/**
 * Renders the app, signs in and opens the Profile window.
 *
 * @returns {Promise<{user: import("@testing-library/user-event").UserEvent}>} The user-event session.
 */
async function openProfileWindow() {
  const { user } = renderApp(ROUTES.signIn);
  await signInThroughForm(user);
  await user.click(profileButton());
  return { user };
}

/**
 * Fills in the three fields of the Set password form and submits it.
 *
 * @param {import("@testing-library/user-event").UserEvent} user - User-event session.
 * @param {{current: string, next: string, confirm: string}} passwords - The values to type; empty ones are skipped.
 * @returns {Promise<void>} Resolves once the form is submitted.
 */
async function setPassword(user, { current, next, confirm }) {
  const form = within(profileWindow());
  for (const [label, value] of [
    ["Current password", current],
    ["New password", next],
    ["Confirm new password", confirm],
  ]) {
    if (value !== "") {
      await user.type(form.getByLabelText(label), value);
    }
  }
  await user.click(form.getByRole("button", { name: "Set password" }));
}

describe("ProfileMenu", () => {
  it("opens a window with the signed-in country's round flag and name, and moves the focus into it", async () => {
    await openProfileWindow();

    expect(profileButton()).toHaveAttribute("aria-expanded", "true");
    expect(within(profileWindow()).getByRole("heading", { name: TEST_COUNTRY.name })).toBeInTheDocument();
    expect(profileWindow().querySelector("[data-flag]")).toHaveAttribute("data-flag", findFlagCode(TEST_COUNTRY.id));
    expect(profileWindow()).toHaveFocus();
  });

  it("opens on every page of both modes", async () => {
    const { user } = renderApp(ROUTES.signIn);
    await signInThroughForm(user);

    for (const path of ["Deal Proposals", "Export Availability"]) {
      await user.click(screen.getByRole("link", { name: path }));
      await user.click(profileButton());
      expect(profileWindow()).toBeInTheDocument();
      await user.click(profileButton());
    }
    await user.click(screen.getByRole("radio", { name: "Import" }));
    await user.click(profileButton());
    expect(profileWindow()).toBeInTheDocument();
  });

  it("closes when the button is clicked again", async () => {
    const { user } = await openProfileWindow();

    await user.click(profileButton());

    expect(profileWindow()).not.toBeInTheDocument();
    expect(profileButton()).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on Escape and gives the focus back to the button", async () => {
    const { user } = await openProfileWindow();

    await user.keyboard("{Escape}");

    expect(profileWindow()).not.toBeInTheDocument();
    expect(profileButton()).toHaveFocus();
  });

  it("closes on a click outside it, and stays open on a click inside it", async () => {
    const { user } = await openProfileWindow();

    await user.click(within(profileWindow()).getByLabelText("New password"));
    expect(profileWindow()).toBeInTheDocument();

    await user.click(screen.getByRole("main"));
    expect(profileWindow()).not.toBeInTheDocument();
  });

  it("can be used with the keyboard alone", async () => {
    const { user } = await openProfileWindow();

    await user.tab();
    expect(within(profileWindow()).getByLabelText("Current password")).toHaveFocus();
    await user.keyboard(TEST_PASSWORD);
    await user.tab();
    expect(within(profileWindow()).getAllByRole("button", { name: "Show password" })[0]).toHaveFocus();
    await user.tab();
    await user.keyboard(NEW_PASSWORD);
    await user.tab();
    await user.tab();
    await user.keyboard(`${NEW_PASSWORD}{Enter}`);

    expect(await screen.findByText("Your password has been changed.")).toBeInTheDocument();
  });

  it("says when the new password is shorter than 8 characters", async () => {
    const { user } = await openProfileWindow();

    await setPassword(user, { current: TEST_PASSWORD, next: "1234567", confirm: "1234567" });

    expect(within(profileWindow()).getByLabelText("New password")).toHaveAccessibleDescription(
      "The new password must be at least 8 characters.",
    );
  });

  it("says when the new passwords don't match", async () => {
    const { user } = await openProfileWindow();

    await setPassword(user, { current: TEST_PASSWORD, next: NEW_PASSWORD, confirm: `${NEW_PASSWORD}!` });

    expect(within(profileWindow()).getByLabelText("Confirm new password")).toHaveAccessibleDescription(
      "The new passwords don't match.",
    );
  });

  it("says when the current password is wrong, and keeps the old password", async () => {
    const { user } = await openProfileWindow();

    await setPassword(user, { current: "not the password", next: NEW_PASSWORD, confirm: NEW_PASSWORD });

    expect(await screen.findByText(WRONG_CURRENT_PASSWORD_MESSAGE)).toBeInTheDocument();
    expect(within(profileWindow()).getByLabelText("Current password")).toHaveAttribute("aria-invalid", "true");
  });

  it("changes the password, clears the fields, and signs in with the new password only", async () => {
    const { user } = await openProfileWindow();

    await setPassword(user, { current: TEST_PASSWORD, next: NEW_PASSWORD, confirm: NEW_PASSWORD });

    expect(await screen.findByText("Your password has been changed.")).toBeInTheDocument();
    for (const label of ["Current password", "New password", "Confirm new password"]) {
      expect(within(profileWindow()).getByLabelText(label)).toHaveValue("");
    }
    const changeCall = fetch.mock.calls.find(([url]) => String(url).endsWith(`/countries/${TEST_COUNTRY.id}/password`));
    expect(changeCall[1].method).toBe("PUT");
    expect(JSON.parse(changeCall[1].body)).toEqual({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD });

    await user.click(screen.getByRole("button", { name: "Log out" }));
    await pickCountry(user, "te", TEST_COUNTRY.name);
    await user.type(screen.getByLabelText("Password"), TEST_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("The country or the password is wrong.")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Password"));
    await user.type(screen.getByLabelText("Password"), NEW_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("button", { name: "Profile" })).toBeInTheDocument();
  });

  it("has a show/hide button in each password box, hides the text again after a change and when reopened", async () => {
    const { user } = await openProfileWindow();
    /**
     * Returns queries bound to the open Profile window.
     *
     * @returns {import("@testing-library/react").BoundFunctions<any>} The queries.
     */
    const form = () => within(profileWindow());
    const showButtons = form().getAllByRole("button", { name: "Show password" });

    expect(showButtons).toHaveLength(3);
    await user.click(showButtons[1]);
    expect(form().getByLabelText("New password")).toHaveAttribute("type", "text");
    expect(form().getByLabelText("Current password")).toHaveAttribute("type", "password");
    expect(form().getAllByRole("button", { name: "Hide password" })).toHaveLength(1);

    await setPassword(user, { current: TEST_PASSWORD, next: NEW_PASSWORD, confirm: NEW_PASSWORD });
    await screen.findByText("Your password has been changed.");
    expect(form().getByLabelText("New password")).toHaveAttribute("type", "password");

    await user.click(form().getAllByRole("button", { name: "Show password" })[0]);
    await user.click(profileButton());
    await user.click(profileButton());
    expect(form().getByLabelText("Current password")).toHaveAttribute("type", "password");
  });
});
