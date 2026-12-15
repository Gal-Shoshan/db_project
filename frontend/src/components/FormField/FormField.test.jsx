/**
 * @file Tests for the form field's show/hide button in password boxes.
 */

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import FormField from "./FormField.jsx";

/**
 * Renders a form with two password fields and a text field.
 *
 * @returns {{user: import("@testing-library/user-event").UserEvent, onSubmit: import("vitest").Mock}} The user-event session and the submit handler.
 */
function renderForm() {
  const onSubmit = vi.fn((event) => event.preventDefault());
  render(
    <form onSubmit={onSubmit}>
      <FormField label="Password" name="password" type="password" defaultValue="secret" />
      <FormField label="Other password" name="other" type="password" defaultValue="other" />
      <FormField label="Name" name="name" defaultValue="Ada" />
    </form>,
  );
  return { user: userEvent.setup(), onSubmit };
}

/**
 * Returns the show/hide button inside the box of a field.
 *
 * @param {string} label - Label of the field.
 * @returns {HTMLElement} The button.
 */
const toggleOf = (label) => within(screen.getByLabelText(label).parentElement).getByRole("button");

describe("FormField password box", () => {
  it("starts hidden, with a Show password button only in password boxes", () => {
    renderForm();

    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(toggleOf("Password")).toHaveAccessibleName("Show password");
    expect(toggleOf("Password")).toHaveAttribute("type", "button");
    expect(toggleOf("Password").querySelector("svg")).toHaveAttribute("data-icon", "eye");
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("shows and hides the text of its own box, changing its label and icon, without submitting", async () => {
    const { user, onSubmit } = renderForm();

    await user.click(toggleOf("Password"));
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Password")).toHaveValue("secret");
    expect(toggleOf("Password")).toHaveAccessibleName("Hide password");
    expect(toggleOf("Password").querySelector("svg")).toHaveAttribute("data-icon", "eye-off");
    expect(screen.getByLabelText("Other password")).toHaveAttribute("type", "password");

    await user.click(toggleOf("Password"));
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("works with the keyboard", async () => {
    const { user, onSubmit } = renderForm();

    toggleOf("Password").focus();
    await user.keyboard("{Enter}");
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
    await user.keyboard(" ");
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
