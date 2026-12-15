/**
 * @file Tests for the Deal Proposals page in both modes: the table, sorting, filters and confirming a deal.
 */

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getDealStatus } from "@/features/deal-proposals/dealProposals.js";
import { getDealStatusLabel } from "@/features/deal-proposals/dealProposalsConfig.js";
import { TEST_COUNTRY } from "@/test/fakeServerApi.js";
import { DEAL_PROPOSAL_FIXTURES } from "@/test/fixtures/dealProposals.js";
import { ROUTES } from "@/routes/paths.js";
import { renderApp } from "@/test/renderApp.jsx";
import { signInThroughForm } from "@/test/signInThroughForm.js";
import { formatCount } from "@/utils/formatters.js";

const IMPORT_DEALS = DEAL_PROPOSAL_FIXTURES.filter((deal) => deal.side === "import");
const EXPORT_DEALS = DEAL_PROPOSAL_FIXTURES.filter((deal) => deal.side === "export");
const IMPORT_WAITING_FOR_BOTH = IMPORT_DEALS.find((deal) => !deal.isConfirmedByYou && !deal.isConfirmedByThem);
const IMPORT_WAITING_FOR_YOU = IMPORT_DEALS.find((deal) => !deal.isConfirmedByYou && deal.isConfirmedByThem);
const IMPORT_FULFILLED = IMPORT_DEALS.find((deal) => deal.isConfirmedByYou && deal.isConfirmedByThem);
const IMPORT_WAITING_FOR_THEM = IMPORT_DEALS.find((deal) => deal.isConfirmedByYou && !deal.isConfirmedByThem);

/**
 * Signs in through the form, picks a mode in the top bar and opens its Deal Proposals option.
 *
 * @param {string} modeLabel - Visible label of the mode, "Import" or "Export".
 * @returns {Promise<{user: import("@testing-library/user-event").UserEvent}>} The user-event session.
 */
async function openDealProposals(modeLabel) {
  const { user } = renderApp(ROUTES.signIn);
  await signInThroughForm(user);
  const personalAreaBar = screen.getByRole("navigation", { name: "Personal area" });
  await user.click(within(personalAreaBar).getByRole("radio", { name: modeLabel }));
  const sidebar = screen.getByRole("navigation", { name: `${modeLabel} options` });
  await user.click(within(sidebar).getByRole("link", { name: "Deal Proposals" }));
  return { user };
}

/**
 * Returns the deals table.
 *
 * @returns {HTMLElement} The table.
 */
const dealsTable = () => screen.getByRole("table", { name: /^Deals proposed for your/ });

/**
 * Returns the column headings of the deals table.
 *
 * @returns {string[]} The headings.
 */
const columnHeadings = () =>
  within(dealsTable())
    .getAllByRole("columnheader")
    .map((header) => header.textContent);

/**
 * Returns the rows of the deals table, without the heading row.
 *
 * @returns {HTMLElement[]} The rows.
 */
const dealRows = () => within(dealsTable()).getAllByRole("row").slice(1);

/**
 * Returns the row of a deal.
 *
 * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal} deal - The deal.
 * @returns {HTMLElement} The row.
 */
const rowOf = (deal) =>
  dealRows().find(
    (row) =>
      row.textContent.startsWith(deal.countryName) && within(row).queryByRole("rowheader", { name: deal.productName }),
  );

/**
 * Returns the text with every regular expression special character escaped.
 *
 * @param {string} text - Plain text, such as a product name.
 * @returns {string} The escaped text.
 */
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Returns the Confirm button of a deal.
 *
 * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal} deal - The deal.
 * @returns {HTMLElement} The button.
 */
const confirmButtonOf = (deal) =>
  screen.getByRole("button", {
    name: new RegExp(`^Confirm(ed)? deal for ${escapeRegExp(deal.productName)} with ${deal.countryName}$`),
  });

/**
 * Returns the Reject button of a deal, or null when the deal has none.
 *
 * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal} deal - The deal.
 * @returns {HTMLElement | null} The button.
 */
const rejectButtonOf = (deal) =>
  screen.queryByRole("button", {
    name: new RegExp(`^Reject deal for ${escapeRegExp(deal.productName)} with ${deal.countryName}$`),
  });

describe("DealProposalsPage", () => {
  it("is the second option of both modes", async () => {
    await openDealProposals("Import");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Deal Proposals");
    const sidebar = screen.getByRole("navigation", { name: "Import options" });
    expect(within(sidebar).getByRole("link", { name: "Deal Proposals" })).toHaveAttribute("aria-current", "page");
  });

  it("shows the import deals with Import from, Product, Amount, Status and Confirm columns", async () => {
    await openDealProposals("Import");

    expect(columnHeadings()).toEqual(["Import from", "Product", "Amount", "Status", "Confirm"]);
    expect(dealRows()).toHaveLength(IMPORT_DEALS.length);
    expect(screen.getByText(`${IMPORT_DEALS.length} deals`)).toBeInTheDocument();
    const cells = within(rowOf(IMPORT_WAITING_FOR_YOU)).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent(IMPORT_WAITING_FOR_YOU.countryName);
    expect(cells[1]).toHaveTextContent(formatCount(IMPORT_WAITING_FOR_YOU.amount));
    expect(cells[2]).toHaveTextContent("Pending on your side");
  });

  it("shows the export deals with an Export to column", async () => {
    await openDealProposals("Export");

    expect(columnHeadings()).toEqual(["Export to", "Product", "Amount", "Status", "Confirm"]);
    expect(dealRows()).toHaveLength(EXPORT_DEALS.length);
  });

  it("lists the deals that wait for the user first, and sorts by amount", async () => {
    const { user } = await openDealProposals("Import");
    expect(within(dealRows()[0]).getAllByRole("cell")[2]).toHaveTextContent("Pending on your side");

    await user.selectOptions(screen.getByLabelText("Sort by"), "Amount: Most First");

    const largestAmount = Math.max(...IMPORT_DEALS.map((deal) => deal.amount));
    expect(within(dealRows()[0]).getAllByRole("cell")[1]).toHaveTextContent(formatCount(largestAmount));
  });

  it("filters by status and by country", async () => {
    const { user } = await openDealProposals("Import");
    await user.click(screen.getByRole("button", { name: /Filters/ }));
    const filters = screen.getByRole("region", { name: "Filters" });

    await user.click(within(filters).getByRole("checkbox", { name: "Fulfilled" }));
    const fulfilledCount = IMPORT_DEALS.filter((deal) => deal.isConfirmedByYou && deal.isConfirmedByThem).length;
    expect(dealRows()).toHaveLength(fulfilledCount);

    await user.click(within(filters).getByRole("button", { name: "Clear all filters" }));
    const importFrom = within(filters).getByRole("group", { name: "Import from" });
    await user.click(within(importFrom).getByRole("checkbox", { name: "Canada" }));
    expect(dealRows()).toHaveLength(IMPORT_DEALS.filter((deal) => deal.countryName === "Canada").length);
  });

  it("keeps the deal unconfirmed when the window is cancelled", async () => {
    const { user } = await openDealProposals("Import");

    await user.click(confirmButtonOf(IMPORT_WAITING_FOR_BOTH));
    const dialog = screen.getByRole("dialog", { name: "Confirm this deal?" });
    expect(dialog).toHaveTextContent(
      `You will import ${formatCount(IMPORT_WAITING_FOR_BOTH.amount)} of ${IMPORT_WAITING_FOR_BOTH.productName} from ${IMPORT_WAITING_FOR_BOTH.countryName}.`,
    );
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(rowOf(IMPORT_WAITING_FOR_BOTH)).toHaveTextContent("Pending on both sides");
    expect(confirmButtonOf(IMPORT_WAITING_FOR_BOTH)).toBeEnabled();
  });

  it("confirms the user's side, moves the status on and keeps it after leaving the page", async () => {
    const { user } = await openDealProposals("Import");

    await user.click(confirmButtonOf(IMPORT_WAITING_FOR_YOU));
    const dialog = screen.getByRole("dialog", { name: "Confirm this deal?" });
    await user.click(within(dialog).getByRole("button", { name: "Confirm" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText(/Its status is now: Fulfilled\.$/)).toBeInTheDocument();
    expect(rowOf(IMPORT_WAITING_FOR_YOU)).toHaveTextContent("Fulfilled");
    expect(confirmButtonOf(IMPORT_WAITING_FOR_YOU)).toBeDisabled();

    const sidebar = screen.getByRole("navigation", { name: "Import options" });
    await user.click(within(sidebar).getByRole("link", { name: "Expected Import" }));
    await user.click(within(sidebar).getByRole("link", { name: "Deal Proposals" }));
    expect(confirmButtonOf(IMPORT_WAITING_FOR_YOU)).toBeDisabled();
  });

  it("does not let a deal the user already confirmed be confirmed again", async () => {
    await openDealProposals("Import");

    expect(confirmButtonOf(IMPORT_FULFILLED)).toBeDisabled();
    expect(confirmButtonOf(IMPORT_FULFILLED)).toHaveTextContent("Confirmed");
    expect(rowOf(IMPORT_FULFILLED)).toHaveTextContent(getDealStatusLabel(getDealStatus(IMPORT_FULFILLED)));
  });

  it("shows a Reject button next to Confirm on every deal that both sides have not confirmed", async () => {
    await openDealProposals("Import");

    for (const deal of [IMPORT_WAITING_FOR_BOTH, IMPORT_WAITING_FOR_YOU, IMPORT_WAITING_FOR_THEM]) {
      expect(within(rowOf(deal)).getByRole("button", { name: /^Reject deal for/ })).toBe(rejectButtonOf(deal));
    }
    expect(rejectButtonOf(IMPORT_FULFILLED)).not.toBeInTheDocument();
  });

  it("keeps the deal when the Reject window is cancelled", async () => {
    const { user } = await openDealProposals("Import");

    await user.click(rejectButtonOf(IMPORT_WAITING_FOR_BOTH));
    const dialog = screen.getByRole("dialog", { name: "Reject this deal?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(rowOf(IMPORT_WAITING_FOR_BOTH)).toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith("/reject"))).toBe(false);
  });

  it("rejects a deal the user already confirmed, removes it and keeps it gone after leaving the page", async () => {
    const { user } = await openDealProposals("Import");
    const countBefore = dealRows().length;

    await user.click(rejectButtonOf(IMPORT_WAITING_FOR_THEM));
    const dialog = screen.getByRole("dialog", { name: "Reject this deal?" });
    expect(dialog).toHaveTextContent(`The deal to import ${formatCount(IMPORT_WAITING_FOR_THEM.amount)} of`);
    await user.click(within(dialog).getByRole("button", { name: "Reject" }));

    expect(await screen.findByText(/It was removed\.$/)).toBeInTheDocument();
    expect(dealRows()).toHaveLength(countBefore - 1);
    expect(rejectButtonOf(IMPORT_WAITING_FOR_THEM)).not.toBeInTheDocument();
    const rejectCall = fetch.mock.calls.find(([url]) => String(url).endsWith(`/deals/${IMPORT_WAITING_FOR_THEM.id}/reject`));
    expect(JSON.parse(rejectCall[1].body)).toEqual({ userId: TEST_COUNTRY.id });

    const sidebar = screen.getByRole("navigation", { name: "Import options" });
    await user.click(within(sidebar).getByRole("link", { name: "Expected Import" }));
    await user.click(within(sidebar).getByRole("link", { name: "Deal Proposals" }));
    await screen.findByRole("table");
    expect(dealRows()).toHaveLength(countBefore - 1);
    expect(rejectButtonOf(IMPORT_WAITING_FOR_THEM)).not.toBeInTheDocument();
  });
});
