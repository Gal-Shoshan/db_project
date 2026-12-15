/**
 * @file Tests for the Export Availability page: layout, the table and its progress bars, sorting, filters and the Set offer window.
 */

import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TEST_COUNTRY } from "@/test/fakeServerApi.js";
import { EXPORT_AVAILABILITY_FIXTURES } from "@/test/fixtures/exportAvailability.js";
import { DEFAULT_TREND_YEARS } from "@/features/trade-lists/tradeListQuery.js";
import { ROUTES } from "@/routes/paths.js";
import { renderApp } from "@/test/renderApp.jsx";
import { signInThroughForm } from "@/test/signInThroughForm.js";
import { formatCount } from "@/utils/formatters.js";
import { countFallingYears } from "@/utils/yearlyTrends.js";

const ITEM_COUNT = EXPORT_AVAILABILITY_FIXTURES.length;
const PARTLY_ORDERED = EXPORT_AVAILABILITY_FIXTURES.find(
  (item) =>
    item.orderedAmount > 0 && item.orderedAmount < item.availableAmount && item.offeredAmount === item.availableAmount,
);
const STILL_TO_OFFER = EXPORT_AVAILABILITY_FIXTURES.find(
  (item) =>
    item.orderedAmount > 0 && item.orderedAmount < item.offeredAmount && item.offeredAmount < item.availableAmount,
);
const FULLY_OFFERED = EXPORT_AVAILABILITY_FIXTURES.find((item) => item.offeredAmount === item.availableAmount);

/**
 * Returns the left sidebar of the Export mode.
 *
 * @returns {HTMLElement} The navigation region with the Export options.
 */
const exportSidebar = () => screen.getByRole("navigation", { name: "Export options" });

/**
 * Signs in through the form, which opens the Export mode, and opens its Export Availability option.
 *
 * @returns {Promise<{user: import("@testing-library/user-event").UserEvent}>} The user-event session.
 */
async function openExportAvailability() {
  const { user } = renderApp(ROUTES.signIn);
  await signInThroughForm(user);
  await user.click(within(exportSidebar()).getByRole("link", { name: "Export Availability" }));
  return { user };
}

/**
 * Returns the table of products the user can export.
 *
 * @returns {HTMLElement} The table.
 */
const exportsTable = () => screen.getByRole("table", { name: "Products you can export" });

/**
 * Returns the product names shown in the table, in display order.
 *
 * @returns {string[]} The product names.
 */
const shownProductNames = () =>
  within(exportsTable())
    .getAllByRole("rowheader")
    .map((cell) => cell.textContent);

/**
 * Returns the cells after the product name in a product's row: available, offered, ordered and Offer.
 *
 * @param {string} productName - The product's name.
 * @returns {HTMLElement[]} The cells.
 */
const cellsOf = (productName) =>
  within(within(exportsTable()).getByRole("rowheader", { name: productName }).closest("tr")).getAllByRole("cell");

/**
 * Opens the Set offer window of a product.
 *
 * @param {import("@testing-library/user-event").UserEvent} user - User-event session.
 * @param {string} productName - The product's name.
 * @returns {Promise<HTMLElement>} The open window.
 */
async function openOfferWindow(user, productName) {
  await user.click(screen.getByRole("button", { name: `Offer ${productName}` }));
  return screen.getByRole("dialog", { name: "Set offer" });
}

describe("ExportAvailabilityPage", () => {
  it("is the first Export option and shows Filters and Sort by above the table", async () => {
    await openExportAvailability();

    expect(
      within(exportSidebar())
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Export Availability", "Deal Proposals"]);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Export Availability");
    expect(screen.getByRole("button", { name: /Filters/ })).toBeInTheDocument();
    expect(screen.getByLabelText("Sort by")).toBeInTheDocument();
    expect(
      within(exportsTable())
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(["Product name", "Available amount", "Recommended amount", "Offered amount", "Ordered amount", "Offer"]);
    expect(screen.getByText(`${ITEM_COUNT} products`)).toBeInTheDocument();
  });

  it("shows how much of the available and offered amounts has been ordered, and how much is left", async () => {
    await openExportAvailability();

    const [available, recommended, offered, ordered] = cellsOf(PARTLY_ORDERED.productName);
    const percent = Math.floor((PARTLY_ORDERED.orderedAmount / PARTLY_ORDERED.availableAmount) * 100);
    const left = PARTLY_ORDERED.availableAmount - PARTLY_ORDERED.orderedAmount;
    expect(available).toHaveTextContent(`${PARTLY_ORDERED.availableAmount}, ${percent}% ordered, ${left} left`);
    expect(offered).toHaveTextContent(`${PARTLY_ORDERED.offeredAmount}, ${percent}% ordered, ${left} left`);
    expect(ordered).toHaveTextContent(String(PARTLY_ORDERED.orderedAmount));
    expect(recommended).toHaveTextContent(formatCount(PARTLY_ORDERED.recommendedAmount));
  });

  it("offers its sort orders, and sorts by product name from Z to A", async () => {
    const { user } = await openExportAvailability();

    const sortMenu = screen.getByLabelText("Sort by");
    expect(
      within(sortMenu)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual([
      "Available Amount: Most First",
      "Offered Amount: Most First",
      "Left of Available: Most First",
      "Left of Available (%): Most First",
      "Left of Offered: Most First",
      "Left of Offered (%): Most First",
      "Product Name: A to Z",
      "Product Name: Z to A",
    ]);
    await user.selectOptions(sortMenu, "Product Name: Z to A");

    const zToA = EXPORT_AVAILABILITY_FIXTURES.map((item) => item.productName).sort((left, right) =>
      right.localeCompare(left),
    );
    expect(shownProductNames()).toEqual(zToA);
  });

  it("offers its filters, and filters by a downward trend over a chosen number of years", async () => {
    const { user } = await openExportAvailability();
    const fallingFiveYears = EXPORT_AVAILABILITY_FIXTURES.filter((item) => countFallingYears(item.yearlyExports) >= 5);

    await user.click(screen.getByRole("button", { name: "Filters" }));
    const panel = screen.getByRole("region", { name: "Filters" });
    expect(
      within(panel)
        .getAllByRole("checkbox")
        .map((box) => box.getAttribute("aria-label") ?? box.parentElement.textContent),
    ).toEqual([
      "Last year exported more than average",
      "Offered less than available",
      `Exports on an upward trend over the last ${DEFAULT_TREND_YEARS} years`,
      `Exports on a downward trend over the last ${DEFAULT_TREND_YEARS} years`,
    ]);
    await user.selectOptions(
      within(panel).getByRole("combobox", { name: "Years of exports on a downward trend" }),
      "5",
    );

    expect(shownProductNames().sort()).toEqual(fallingFiveYears.map((item) => item.productName).sort());
  });

  it("opens the Set offer window at the current offered amount, on a ruler from the ordered amount to the available amount", async () => {
    const { user } = await openExportAvailability();

    const offerWindow = await openOfferWindow(user, STILL_TO_OFFER.productName);

    expect(offerWindow).toHaveTextContent(STILL_TO_OFFER.productName);
    const ruler = within(offerWindow).getByRole("slider", { name: "Offered amount" });
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(STILL_TO_OFFER.offeredAmount));
    expect(ruler).toHaveAttribute("min", String(STILL_TO_OFFER.orderedAmount));
    expect(ruler).toHaveAttribute("max", String(STILL_TO_OFFER.availableAmount));
    expect(ruler).toHaveAccessibleDescription(
      `From the ordered amount (${formatCount(STILL_TO_OFFER.orderedAmount)}) up to the available amount (${formatCount(STILL_TO_OFFER.availableAmount)}).`,
    );
    expect(within(offerWindow).getByRole("button", { name: "Set offer" })).toBeDisabled();
  });

  it("does not go above the available amount", async () => {
    const { user } = await openExportAvailability();
    const offerWindow = await openOfferWindow(user, FULLY_OFFERED.productName);
    const ruler = within(offerWindow).getByRole("slider", { name: "Offered amount" });

    ruler.focus();
    await user.keyboard("{ArrowRight}");
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(FULLY_OFFERED.availableAmount));
    expect(within(offerWindow).getByRole("button", { name: "Set offer" })).toBeDisabled();

    fireEvent.change(ruler, { target: { value: String(FULLY_OFFERED.availableAmount + 50) } });
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(FULLY_OFFERED.availableAmount));
  });

  it("sets an offered amount typed in the field, and refuses one above the available amount", async () => {
    const { user } = await openExportAvailability();
    const offerWindow = await openOfferWindow(user, STILL_TO_OFFER.productName);
    const field = within(offerWindow).getByRole("textbox", { name: "Offered amount" });
    const ruler = within(offerWindow).getByRole("slider", { name: "Offered amount" });

    await user.clear(field);
    await user.type(field, String(STILL_TO_OFFER.availableAmount + 1));
    expect(field).toHaveAccessibleDescription(
      `Enter a whole number from ${formatCount(STILL_TO_OFFER.orderedAmount)} to ${formatCount(STILL_TO_OFFER.availableAmount)}.`,
    );
    expect(within(offerWindow).getByRole("button", { name: "Set offer" })).toBeDisabled();

    const typedAmount = STILL_TO_OFFER.offeredAmount + 1;
    await user.clear(field);
    await user.type(field, String(typedAmount));
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(typedAmount));
    await user.click(within(offerWindow).getByRole("button", { name: "Set offer" }));

    await screen.findByText(new RegExp(`^Offered amount of ${STILL_TO_OFFER.productName} is now ${typedAmount}`));
    expect(cellsOf(STILL_TO_OFFER.productName)[2]).toHaveTextContent(new RegExp(`^${typedAmount},`));
  });

  it("closes without a change when Cancel is pressed", async () => {
    const { user } = await openExportAvailability();
    const offerWindow = await openOfferWindow(user, STILL_TO_OFFER.productName);
    fireEvent.change(within(offerWindow).getByRole("slider", { name: "Offered amount" }), {
      target: { value: String(STILL_TO_OFFER.availableAmount) },
    });

    await user.click(within(offerWindow).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(cellsOf(STILL_TO_OFFER.productName)[2]).toHaveTextContent(new RegExp(`^${STILL_TO_OFFER.offeredAmount},`));
  });

  it("raises the offered amount on the ruler, reports it and keeps it after visiting another page", async () => {
    const { user } = await openExportAvailability();
    const offerWindow = await openOfferWindow(user, STILL_TO_OFFER.productName);
    fireEvent.change(within(offerWindow).getByRole("slider", { name: "Offered amount" }), {
      target: { value: String(STILL_TO_OFFER.availableAmount) },
    });

    await user.click(within(offerWindow).getByRole("button", { name: "Set offer" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        `Offered amount of ${STILL_TO_OFFER.productName} is now ${STILL_TO_OFFER.availableAmount} (was ${STILL_TO_OFFER.offeredAmount}).`,
      ),
    ).toBeInTheDocument();

    await user.click(within(exportSidebar()).getByRole("link", { name: "Deal Proposals" }));
    await user.click(within(exportSidebar()).getByRole("link", { name: "Export Availability" }));
    expect(cellsOf(STILL_TO_OFFER.productName)[2]).toHaveTextContent(new RegExp(`^${STILL_TO_OFFER.availableAmount},`));
  });

  it("lowers the offered amount down to the ordered amount, and refuses a lower one", async () => {
    const { user } = await openExportAvailability();
    const offerWindow = await openOfferWindow(user, STILL_TO_OFFER.productName);
    const field = within(offerWindow).getByRole("textbox", { name: "Offered amount" });

    await user.clear(field);
    await user.type(field, String(STILL_TO_OFFER.orderedAmount - 1));
    expect(field).toHaveAccessibleDescription(
      `The amount can't be lower than the ordered amount (${formatCount(STILL_TO_OFFER.orderedAmount)}).`,
    );
    expect(within(offerWindow).getByRole("button", { name: "Set offer" })).toBeDisabled();

    await user.clear(field);
    await user.type(field, String(STILL_TO_OFFER.orderedAmount));
    await user.click(within(offerWindow).getByRole("button", { name: "Set offer" }));

    expect(
      await screen.findByText(
        `Offered amount of ${STILL_TO_OFFER.productName} is now ${STILL_TO_OFFER.orderedAmount} (was ${STILL_TO_OFFER.offeredAmount}).`,
      ),
    ).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      "/api/offers/total",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ userId: TEST_COUNTRY.id, productId: STILL_TO_OFFER.productId, amount: STILL_TO_OFFER.orderedAmount }),
      }),
    );
  });
});
