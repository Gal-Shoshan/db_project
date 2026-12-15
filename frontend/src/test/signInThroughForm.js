/**
 * @file Test helper that signs in through the sign-in form, the only way into the personal area.
 */

import { screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import { TEST_COUNTRY, TEST_PASSWORD } from "./fakeServerApi.js";

/**
 * Picks a country from the sign-in form's country list once the list has loaded.
 *
 * @param {import("@testing-library/user-event").UserEvent} user - User-event session.
 * @param {string} typedText - Text to type before picking.
 * @param {string} countryName - Name of the country to pick from the list.
 * @returns {Promise<void>} Resolves once the country is picked.
 */
export async function pickCountry(user, typedText, countryName) {
  await screen.findByRole("option", { name: countryName, hidden: true });
  await user.type(screen.getByRole("combobox", { name: "Country" }), typedText);
  await user.click(screen.getByRole("option", { name: countryName }));
}

/**
 * Fills in the sign-in form that is on screen with the test country and password, submits it and waits for the first page of the personal area.
 *
 * @param {import("@testing-library/user-event").UserEvent} user - User-event session.
 * @returns {Promise<void>} Resolves once a page of the personal area is shown.
 */
export async function signInThroughForm(user) {
  await pickCountry(user, TEST_COUNTRY.name.slice(0, 2), TEST_COUNTRY.name);
  await user.type(screen.getByLabelText("Password"), TEST_PASSWORD);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).not.toHaveTextContent("Sign in"));
}
