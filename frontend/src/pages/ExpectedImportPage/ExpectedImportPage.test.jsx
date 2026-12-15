/**
 * @file Tests for the Expected Import page: layout, the table and its progress bars, sorting, filters and the Set order window.
 */

import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fromPosition } from "@/components/AmountRuler/rulerScale.js";
import { MAX_ORDERED_AMOUNT } from "@/features/expected-imports/expectedImports.js";
import { DEFAULT_EXPECTED_IMPORT_SORT } from "@/features/expected-imports/expectedImportsConfig.js";
import { EXPECTED_IMPORT_FIXTURES } from "@/test/fixtures/expectedImports.js";
import { sortExpectedImports } from "@/features/expected-imports/searchExpectedImports.js";
import { DEFAULT_TREND_YEARS } from "@/features/trade-lists/tradeListQuery.js";
import { ROUTES } from "@/routes/paths.js";
import { TEST_COUNTRY } from "@/test/fakeServerApi.js";
import { renderApp } from "@/test/renderApp.jsx";
import { signInThroughForm } from "@/test/signInThroughForm.js";
import { formatCount } from "@/utils/formatters.js";
import { countRisingYears } from "@/utils/yearlyTrends.js";

const IMPORT_COUNT = EXPECTED_IMPORT_FIXTURES.length;
const PARTLY_RECEIVED = EXPECTED_IMPORT_FIXTURES.find(
  (item) =>
    item.receivedAmount > 0 &&
    item.receivedAmount < item.recommendedAmount &&
    item.orderedAmount === item.recommendedAmount,
);
const OVER_RECOMMENDED = EXPECTED_IMPORT_FIXTURES.find((item) => item.receivedAmount > item.recommendedAmount);
const NOTHING_ORDERED = EXPECTED_IMPORT_FIXTURES.find((item) => item.orderedAmount === 0);
const PARTLY_ARRIVED_ORDER = EXPECTED_IMPORT_FIXTURES.find(
  (item) => item.receivedAmount > 0 && item.receivedAmount < item.orderedAmount,
);
const FULLY_ARRIVED_ORDER = EXPECTED_IMPORT_FIXTURES.find(
  (item) => item.receivedAmount > 0 && item.receivedAmount === item.orderedAmount,
);

/**
 * Returns the left sidebar of the Import mode.
 *
 * @returns {HTMLElement} The navigation region with the Import options.
 */
const importSidebar = () => screen.getByRole("navigation", { name: "Import options" });

/**
 * Signs in through the form and picks the Import mode, which opens on Expected Import.
 *
 * @returns {Promise<{user: import("@testing-library/user-event").UserEvent}>} The user-event session.
 */
async function openExpectedImport() {
  const { user } = renderApp(ROUTES.signIn);
  await signInThroughForm(user);
  const personalAreaBar = screen.getByRole("navigation", {
    name: "Personal area",
  });
  await user.click(within(personalAreaBar).getByRole("radio", { name: "Import" }));
  return { user };
}

/**
 * Returns the expected imports table.
 *
 * @returns {HTMLElement} The table.
 */
const importsTable = () => screen.getByRole("table", { name: "Products you expect to import" });

/**
 * Returns the product names shown in the table, in display order.
 *
 * @returns {string[]} The product names.
 */
const shownProductNames = () =>
  within(importsTable())
    .getAllByRole("rowheader")
    .map((cell) => cell.textContent);

/**
 * Returns the cells after the product name in a product's row: recommended, ordered, received and Order.
 *
 * @param {string} productName - The product's name.
 * @returns {HTMLElement[]} The cells.
 */
const cellsOf = (productName) =>
  within(within(importsTable()).getByRole("rowheader", { name: productName }).closest("tr")).getAllByRole("cell");

/**
 * Opens the Set order window of a product.
 *
 * @param {import("@testing-library/user-event").UserEvent} user - User-event session.
 * @param {string} productName - The product's name.
 * @returns {Promise<HTMLElement>} The open window.
 */
async function openOrderWindow(user, productName) {
  await user.click(screen.getByRole("button", { name: `Order ${productName}` }));
  return screen.getByRole("dialog", { name: "Set order" });
}

/**
 * Asserts that the elements appear in the page in the given order.
 *
 * @param {...HTMLElement} elements - Elements in their expected order.
 */
function expectInDocumentOrder(...elements) {
  elements.slice(1).forEach((element, index) => {
    const isAfterPrevious = elements[index].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(isAfterPrevious).toBeTruthy();
  });
}

describe("ExpectedImportPage", () => {
  it("is the first Import option and shows Filters and Sort by above the table", async () => {
    await openExpectedImport();

    expect(
      within(importSidebar())
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Expected Import", "Deal Proposals"]);
    expect(within(importSidebar()).getByRole("link", { name: "Expected Import" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Expected Import");
    expectInDocumentOrder(
      screen.getByRole("button", { name: /Filters/ }),
      screen.getByLabelText("Sort by"),
      importsTable(),
    );
  });

  it("lists every product with its columns, the most recommended first", async () => {
    await openExpectedImport();

    expect(
      within(importsTable())
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(["Product name", "Recommended amount", "Amount ordered", "Amount received", "Order"]);
    expect(screen.getByText(`${IMPORT_COUNT} products`)).toBeInTheDocument();
    const expectedOrder = sortExpectedImports(EXPECTED_IMPORT_FIXTURES, DEFAULT_EXPECTED_IMPORT_SORT);
    expect(shownProductNames()).toEqual(expectedOrder.map((item) => item.productName));
  });

  it("shows how much of the recommended and ordered amounts has been received, and how much is missing", async () => {
    await openExpectedImport();

    const [recommended, ordered, received] = cellsOf(PARTLY_RECEIVED.productName);
    const percent = Math.floor((PARTLY_RECEIVED.receivedAmount / PARTLY_RECEIVED.recommendedAmount) * 100);
    const missing = PARTLY_RECEIVED.recommendedAmount - PARTLY_RECEIVED.receivedAmount;
    expect(recommended).toHaveTextContent(
      `${PARTLY_RECEIVED.recommendedAmount}, ${percent}% received, ${missing} left`,
    );
    expect(ordered).toHaveTextContent(`${PARTLY_RECEIVED.orderedAmount}, ${percent}% received, ${missing} left`);
    expect(received).toHaveTextContent(String(PARTLY_RECEIVED.receivedAmount));

    const [, nothingOrdered] = cellsOf(NOTHING_ORDERED.productName);
    expect(nothingOrdered).toHaveTextContent("0, 0% received, 0 left");
  });

  it("shows 100+ and the extra units when more than the recommended amount was received", async () => {
    await openExpectedImport();

    const [recommended, ordered] = cellsOf(OVER_RECOMMENDED.productName);
    const extra = OVER_RECOMMENDED.receivedAmount - OVER_RECOMMENDED.recommendedAmount;
    expect(recommended).toHaveTextContent(`100+ received, ${extra} extra`);
    const orderedPercent = Math.floor((OVER_RECOMMENDED.receivedAmount / OVER_RECOMMENDED.orderedAmount) * 100);
    const orderedMissing = OVER_RECOMMENDED.orderedAmount - OVER_RECOMMENDED.receivedAmount;
    expect(ordered).toHaveTextContent(`${orderedPercent}% received, ${orderedMissing} left`);
  });

  it("sorts by the ordered units that have not arrived yet, most first", async () => {
    const { user } = await openExpectedImport();
    const byLeftToOrder = [...EXPECTED_IMPORT_FIXTURES].sort(
      (left, right) =>
        right.orderedAmount - right.receivedAmount - (left.orderedAmount - left.receivedAmount) ||
        left.productName.localeCompare(right.productName),
    );

    await user.selectOptions(screen.getByLabelText("Sort by"), "Left to Order: Most First");

    expect(shownProductNames()).toEqual(byLeftToOrder.map((item) => item.productName));
  });

  it("sorts by product name", async () => {
    const { user } = await openExpectedImport();

    await user.selectOptions(screen.getByLabelText("Sort by"), "Product Name: A to Z");

    expect(shownProductNames()).toEqual(
      sortExpectedImports(EXPECTED_IMPORT_FIXTURES, "name-asc").map((item) => item.productName),
    );
  });

  it("offers only its sort orders", async () => {
    await openExpectedImport();

    const sortOptions = within(screen.getByLabelText("Sort by")).getAllByRole("option");
    expect(sortOptions.map((option) => option.textContent)).toEqual([
      "Recommended Amount: Most First",
      "Amount Ordered: Most First",
      "Left to Recommended: Most First",
      "Left to Recommended (%): Most First",
      "Left to Order: Most First",
      "Left to Order (%): Most First",
      "Product Name: A to Z",
      "Product Name: Z to A",
    ]);
  });

  it("offers only its filters, with 1 to 10 years for each trend", async () => {
    const { user } = await openExpectedImport();

    await user.click(screen.getByRole("button", { name: "Filters" }));

    const panel = screen.getByRole("region", { name: "Filters" });
    expect(
      within(panel)
        .getAllByRole("checkbox")
        .map((box) => box.getAttribute("aria-label") ?? box.parentElement.textContent),
    ).toEqual([
      "Last year needed more than average",
      "Ordered less than recommended",
      "Ordered more than recommended",
      `Imports on an upward trend over the last ${DEFAULT_TREND_YEARS} years`,
      `Imports on a downward trend over the last ${DEFAULT_TREND_YEARS} years`,
    ]);
    const upwardYears = within(panel).getByRole("combobox", { name: "Years of imports on an upward trend" });
    expect(
      within(upwardYears)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(Array.from({ length: 10 }, (_, index) => String(index + 1)));
  });

  it("filters to products ordered less than recommended and clears the filter", async () => {
    const { user } = await openExpectedImport();
    const orderedLess = EXPECTED_IMPORT_FIXTURES.filter((item) => item.orderedAmount < item.recommendedAmount);

    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.click(screen.getByRole("checkbox", { name: "Ordered less than recommended" }));

    expect(screen.getByText(`${orderedLess.length} of ${IMPORT_COUNT} products`)).toBeInTheDocument();
    expect(shownProductNames().sort()).toEqual(orderedLess.map((item) => item.productName).sort());

    await user.click(screen.getByRole("button", { name: "Clear all filters" }));
    expect(shownProductNames()).toHaveLength(IMPORT_COUNT);
  });

  it("turns a trend filter on when its number of years is picked, and filters by it", async () => {
    const { user } = await openExpectedImport();
    const risingFiveYears = EXPECTED_IMPORT_FIXTURES.filter((item) => countRisingYears(item.yearlyImports) >= 5);

    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Years of imports on an upward trend" }), "5");

    expect(screen.getByRole("checkbox", { name: "Imports on an upward trend over the last 5 years" })).toBeChecked();
    expect(shownProductNames().sort()).toEqual(risingFiveYears.map((item) => item.productName).sort());
  });

  it("opens the Set order window at the current amount ordered, on a ruler from the amount received to 10 million", async () => {
    const { user } = await openExpectedImport();

    const orderWindow = await openOrderWindow(user, PARTLY_ARRIVED_ORDER.productName);

    expect(orderWindow).toHaveTextContent(PARTLY_ARRIVED_ORDER.productName);
    const ruler = within(orderWindow).getByRole("slider", { name: "Amount ordered" });
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(PARTLY_ARRIVED_ORDER.orderedAmount));
    expect(ruler).toHaveAccessibleDescription(
      `From the amount received (${formatCount(PARTLY_ARRIVED_ORDER.receivedAmount)}) up to ${formatCount(MAX_ORDERED_AMOUNT)}.`,
    );
    expect(within(orderWindow).getByRole("textbox", { name: "Amount ordered" })).toHaveValue(
      formatCount(PARTLY_ARRIVED_ORDER.orderedAmount),
    );
    expect(within(orderWindow).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(within(orderWindow).getByRole("button", { name: "Set order" })).toBeDisabled();
  });

  it("moves by 1 unit with the arrow keys, and not below the amount already ordered", async () => {
    const { user } = await openExpectedImport();
    const orderWindow = await openOrderWindow(user, FULLY_ARRIVED_ORDER.productName);
    const ruler = within(orderWindow).getByRole("slider", { name: "Amount ordered" });

    ruler.focus();
    await user.keyboard("{ArrowLeft}");
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(FULLY_ARRIVED_ORDER.orderedAmount));
    expect(within(orderWindow).getByRole("button", { name: "Set order" })).toBeDisabled();

    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(FULLY_ARRIVED_ORDER.orderedAmount + 2));
    expect(within(orderWindow).getByRole("button", { name: "Set order" })).toBeEnabled();
  });

  it("moves the ruler to an amount typed in the field, keeping only digits", async () => {
    const { user } = await openExpectedImport();
    const orderWindow = await openOrderWindow(user, PARTLY_ARRIVED_ORDER.productName);
    const field = within(orderWindow).getByRole("textbox", { name: "Amount ordered" });
    const ruler = within(orderWindow).getByRole("slider", { name: "Amount ordered" });

    await user.clear(field);
    await user.type(field, "2,5x00");

    expect(field).toHaveValue("2500");
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(2500));
    expect(within(orderWindow).getByRole("button", { name: "Set order" })).toBeEnabled();
  });

  it("follows typed amounts in range, refuses one outside it, and moves it into the range when leaving the field", async () => {
    const { user } = await openExpectedImport();
    const orderWindow = await openOrderWindow(user, PARTLY_ARRIVED_ORDER.productName);
    const field = within(orderWindow).getByRole("textbox", { name: "Amount ordered" });
    const ruler = within(orderWindow).getByRole("slider", { name: "Amount ordered" });
    const rangeMessage = `Enter a whole number from ${formatCount(PARTLY_ARRIVED_ORDER.receivedAmount)} to ${formatCount(MAX_ORDERED_AMOUNT)}.`;

    await user.clear(field);
    await user.type(field, "20000000");
    expect(field).toHaveAccessibleDescription(rangeMessage);
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(2_000_000));
    expect(within(orderWindow).getByRole("button", { name: "Set order" })).toBeDisabled();

    await user.tab();
    expect(field).toHaveValue(formatCount(MAX_ORDERED_AMOUNT));
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(MAX_ORDERED_AMOUNT));
    expect(within(orderWindow).getByRole("button", { name: "Set order" })).toBeEnabled();

    await user.clear(field);
    await user.type(field, String(PARTLY_ARRIVED_ORDER.receivedAmount - 1));
    expect(field).toHaveAccessibleDescription(
      `The amount can't be lower than the amount received (${formatCount(PARTLY_ARRIVED_ORDER.receivedAmount)}).`,
    );
    expect(within(orderWindow).getByRole("button", { name: "Set order" })).toBeDisabled();
    await user.tab();
    expect(field).toHaveValue(formatCount(PARTLY_ARRIVED_ORDER.receivedAmount));
  });

  it("drags along a logarithmic scale up to 10 million", async () => {
    const { user } = await openExpectedImport();
    const orderWindow = await openOrderWindow(user, PARTLY_ARRIVED_ORDER.productName);
    const ruler = within(orderWindow).getByRole("slider", { name: "Amount ordered" });
    const range = { min: PARTLY_ARRIVED_ORDER.receivedAmount, max: MAX_ORDERED_AMOUNT, scale: "log" };

    fireEvent.change(ruler, { target: { value: "500" } });
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(fromPosition(500, range)));

    fireEvent.change(ruler, { target: { value: ruler.max } });
    expect(ruler).toHaveAttribute("aria-valuetext", formatCount(MAX_ORDERED_AMOUNT));
  });

  it("closes without a change when Cancel is pressed", async () => {
    const { user } = await openExpectedImport();
    const orderWindow = await openOrderWindow(user, PARTLY_ARRIVED_ORDER.productName);
    within(orderWindow).getByRole("slider", { name: "Amount ordered" }).focus();
    await user.keyboard("{ArrowRight}");

    await user.click(within(orderWindow).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(cellsOf(PARTLY_ARRIVED_ORDER.productName)[1]).toHaveTextContent(
      new RegExp(`^${PARTLY_ARRIVED_ORDER.orderedAmount},`),
    );
  });

  it("shows why the list could not be loaded, and loads it again on Try again", async () => {
    const { user } = await openExpectedImport();
    const workingFetch = fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: { message: "Database is down." } }), { status: 500 })),
    );
    await user.click(within(importSidebar()).getByRole("link", { name: "Deal Proposals" }));
    await user.click(within(importSidebar()).getByRole("link", { name: "Expected Import" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Database is down.");

    vi.stubGlobal("fetch", workingFetch);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table", { name: "Products you expect to import" })).toBeInTheDocument();
  });

  it("raises the amount ordered on the ruler, reports it and keeps it after visiting another page", async () => {
    const { user } = await openExpectedImport();
    const orderWindow = await openOrderWindow(user, PARTLY_ARRIVED_ORDER.productName);
    within(orderWindow).getByRole("slider", { name: "Amount ordered" }).focus();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");

    await user.click(within(orderWindow).getByRole("button", { name: "Set order" }));

    const newOrderedAmount = PARTLY_ARRIVED_ORDER.orderedAmount + 3;
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        `Amount ordered of ${PARTLY_ARRIVED_ORDER.productName} is now ${newOrderedAmount} (was ${PARTLY_ARRIVED_ORDER.orderedAmount}).`,
      ),
    ).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      "/api/orders/total",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ userId: TEST_COUNTRY.id, productId: PARTLY_ARRIVED_ORDER.productId, amount: newOrderedAmount }),
      }),
    );

    await user.click(within(importSidebar()).getByRole("link", { name: "Deal Proposals" }));
    await user.click(within(importSidebar()).getByRole("link", { name: "Expected Import" }));
    expect(cellsOf(PARTLY_ARRIVED_ORDER.productName)[1]).toHaveTextContent(new RegExp(`^${newOrderedAmount},`));
  });

  it("lowers the amount ordered down to the amount received", async () => {
    const { user } = await openExpectedImport();
    const orderWindow = await openOrderWindow(user, PARTLY_ARRIVED_ORDER.productName);
    const field = within(orderWindow).getByRole("textbox", { name: "Amount ordered" });

    await user.clear(field);
    await user.type(field, String(PARTLY_ARRIVED_ORDER.receivedAmount));
    await user.click(within(orderWindow).getByRole("button", { name: "Set order" }));

    expect(
      await screen.findByText(
        `Amount ordered of ${PARTLY_ARRIVED_ORDER.productName} is now ${PARTLY_ARRIVED_ORDER.receivedAmount} (was ${PARTLY_ARRIVED_ORDER.orderedAmount}).`,
      ),
    ).toBeInTheDocument();
    expect(cellsOf(PARTLY_ARRIVED_ORDER.productName)[1]).toHaveTextContent(
      new RegExp(`^${PARTLY_ARRIVED_ORDER.receivedAmount},`),
    );
  });

  it("reports the server's message when it refuses a lower amount", async () => {
    const { user } = await openExpectedImport();
    const workingFetch = fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, options) =>
        String(url).endsWith("/orders/total")
          ? new Response(JSON.stringify({ error: { message: "The amount ordered can't be lower than the amount received (9)." } }), {
              status: 400,
            })
          : workingFetch(url, options),
      ),
    );
    const orderWindow = await openOrderWindow(user, PARTLY_ARRIVED_ORDER.productName);
    const field = within(orderWindow).getByRole("textbox", { name: "Amount ordered" });

    await user.clear(field);
    await user.type(field, String(PARTLY_ARRIVED_ORDER.receivedAmount));
    await user.click(within(orderWindow).getByRole("button", { name: "Set order" }));

    expect(
      await screen.findByText(
        `The amount ordered of ${PARTLY_ARRIVED_ORDER.productName} was not changed: The amount ordered can't be lower than the amount received (9).`,
      ),
    ).toBeInTheDocument();
  });
});
