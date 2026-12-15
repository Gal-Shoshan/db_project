/**
 * @file Tests for the personal area: entry only with a session, the top bar, the modes and their sidebars, the profile window, logging out, and the session on public pages.
 */

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useNavigate } from "react-router";
import { describe, expect, it } from "vitest";
import App from "@/App.jsx";
import { ROUTES } from "@/routes/paths.js";
import { TEST_COUNTRY } from "@/test/fakeServerApi.js";
import { renderApp } from "@/test/renderApp.jsx";
import { signInThroughForm } from "@/test/signInThroughForm.js";

/**
 * Returns the main heading of the current page.
 *
 * @returns {HTMLElement} The level-one heading.
 */
const pageHeading = () => screen.getByRole("heading", { level: 1 });

/**
 * Returns the personal-area top bar.
 *
 * @returns {HTMLElement} The navigation region of the personal area.
 */
const personalAreaBar = () => screen.getByRole("navigation", { name: "Personal area" });

/**
 * Picks a mode in the top bar.
 *
 * @param {import("@testing-library/user-event").UserEvent} user - User-event session.
 * @param {string} modeLabel - Visible label of the mode, for example "Import".
 * @returns {Promise<void>} Resolves once the mode is clicked.
 */
const chooseMode = (user, modeLabel) => user.click(within(personalAreaBar()).getByRole("radio", { name: modeLabel }));

/**
 * Renders the app on the sign-in page and signs in through the form.
 *
 * @returns {Promise<{user: import("@testing-library/user-event").UserEvent}>} The user-event session.
 */
async function renderSignedIn() {
  const { user } = renderApp(ROUTES.signIn);
  await signInThroughForm(user);
  return { user };
}

/**
 * Renders buttons that step the router history back and forward, standing in for the browser's buttons.
 *
 * @returns {JSX.Element} The history buttons.
 */
function HistoryButtons() {
  const navigate = useNavigate();
  return (
    <div>
      <button type="button" onClick={() => navigate(-1)}>
        History back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        History forward
      </button>
    </div>
  );
}

describe("Personal area", () => {
  it("opens on the Export mode's Export Availability option after signing in", async () => {
    await renderSignedIn();
    expect(pageHeading()).toHaveTextContent("Export Availability");
    expect(within(personalAreaBar()).getByRole("radio", { name: "Export" })).toBeChecked();
  });

  it("shows the Export options in a sidebar, with Export Availability selected", async () => {
    await renderSignedIn();
    const sidebar = screen.getByRole("navigation", { name: "Export options" });
    expect(within(sidebar).getAllByRole("link").map((link) => link.textContent)).toEqual(["Export Availability", "Deal Proposals"]);
    expect(within(sidebar).getByRole("link", { name: "Export Availability" })).toHaveAttribute("aria-current", "page");
  });

  it("shows the Import options in a sidebar, with Expected Import selected", async () => {
    const { user } = await renderSignedIn();

    await chooseMode(user, "Import");

    expect(pageHeading()).toHaveTextContent("Expected Import");
    const sidebar = screen.getByRole("navigation", { name: "Import options" });
    expect(within(sidebar).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Expected Import",
      "Deal Proposals",
    ]);
    expect(within(sidebar).getByRole("link", { name: "Expected Import" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("navigation", { name: "Export options" })).not.toBeInTheDocument();
  });

  it("offers only the Export and Import modes", async () => {
    await renderSignedIn();

    expect(within(personalAreaBar()).getAllByRole("radio")).toHaveLength(2);
    expect(within(personalAreaBar()).getByRole("radio", { name: "Export" })).toBeInTheDocument();
    expect(within(personalAreaBar()).getByRole("radio", { name: "Import" })).toBeInTheDocument();
  });

  it("cannot be opened by URL without signing in", () => {
    renderApp(ROUTES.sellExportAvailability);
    expect(pageHeading()).toHaveTextContent("Sign in");
  });

  it("has no profile page at the old profile path", () => {
    renderApp("/personal-area/profile");
    expect(pageHeading()).toHaveTextContent("Page not found");
  });

  it("puts the mode, the Profile button and the log-out button in the top bar, and no links", async () => {
    await renderSignedIn();
    const bar = personalAreaBar();

    expect(within(bar).getByRole("radiogroup", { name: "Mode" })).toBeInTheDocument();
    expect(within(bar).queryAllByRole("link")).toEqual([]);
    expect(within(bar).getByRole("button", { name: "Profile" })).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Log out" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();
    const linkTargets = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(linkTargets).not.toContain(ROUTES.home);
    expect(linkTargets).not.toContain(ROUTES.personalArea);
  });

  it("opens the profile window over the current page, which stays open behind it", async () => {
    const { user } = await renderSignedIn();
    const bar = personalAreaBar();

    await user.click(within(bar).getByRole("button", { name: "Profile" }));

    expect(screen.getByRole("dialog", { name: TEST_COUNTRY.name })).toBeInTheDocument();
    expect(pageHeading()).toHaveTextContent("Export Availability");
    expect(within(bar).getByRole("radio", { name: "Export" })).toBeChecked();
  });

  it("logs out to the sign-in page", async () => {
    const { user } = await renderSignedIn();

    await user.click(within(personalAreaBar()).getByRole("button", { name: "Log out" }));

    expect(pageHeading()).toHaveTextContent("Sign in");
    expect(screen.queryByRole("navigation", { name: "Personal area" })).not.toBeInTheDocument();
  });

  it("keeps the session on public pages, and sends a signed-in user from Sign in to the personal area", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={[ROUTES.home, ROUTES.signIn]} initialIndex={1}>
        <App />
        <HistoryButtons />
      </MemoryRouter>,
    );
    await signInThroughForm(user);
    expect(pageHeading()).toHaveTextContent("Export Availability");

    await user.click(screen.getByRole("button", { name: "History back" }));
    expect(pageHeading()).toHaveTextContent("Welcome to DB Project");
    const mainBar = screen.getByRole("navigation", { name: "Main" });
    expect(within(mainBar).getByRole("link", { name: "Personal area" })).toBeInTheDocument();
    expect(within(mainBar).getByRole("button", { name: "Log out" })).toBeInTheDocument();
    expect(within(mainBar).queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "History forward" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Export Availability" })).toBeInTheDocument();
  });

  it("logs out from the public top bar", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={[ROUTES.home, ROUTES.signIn]} initialIndex={1}>
        <App />
        <HistoryButtons />
      </MemoryRouter>,
    );
    await signInThroughForm(user);
    await user.click(screen.getByRole("button", { name: "History back" }));

    await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("button", { name: "Log out" }));

    expect(pageHeading()).toHaveTextContent("Sign in");
    expect(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Sign in" })).toBeInTheDocument();
  });
});
