/**
 * @file Filtering and sorting rules every trade list shares: by product name, by an amount, and by the yearly history of amounts.
 *
 * These are pure functions over a list, so the same rules can later be
 * applied to lists fetched from an API. Every selected filter must match.
 */

import { countFallingYears, countRisingYears, isLastYearAboveAverage } from "@/utils/yearlyTrends.js";

/** Filter id: last year's amount was above the average of the years before. */
export const LAST_YEAR_ABOVE_AVERAGE_FILTER = "last-year-above-average";

/** Filter id: the amount rose every year over the chosen number of years. */
export const UPWARD_TREND_FILTER = "upward-trend";

/** Filter id: the amount fell every year over the chosen number of years. */
export const DOWNWARD_TREND_FILTER = "downward-trend";

/**
 * Compares two products by name from A to Z, then by code.
 *
 * @param {{id: string, productName: string}} left - First product.
 * @param {{id: string, productName: string}} right - Second product.
 * @returns {number} Negative when left comes first.
 */
export const compareByProductName = (left, right) =>
  left.productName.localeCompare(right.productName) || left.id.localeCompare(right.id);

/**
 * Returns a comparator that puts the largest value first, with ties by product name.
 *
 * @param {function(object): number} getValue - Reads the value to sort by.
 * @returns {function(object, object): number} The comparator.
 */
export const mostFirst = (getValue) => (left, right) =>
  getValue(right) - getValue(left) || compareByProductName(left, right);

/**
 * Returns the tests of the filters over a product's yearly history.
 *
 * A trend filter matches when the amount rose (or fell) every year for at
 * least the chosen number of years, ending last year.
 *
 * @param {import("./tradeListQuery.js").TradeListQuery} query - The list state, for the trend years.
 * @param {function(object): ReadonlyArray<number>} getYearlyAmounts - Reads a product's yearly amounts, oldest first.
 * @returns {Record<string, function(object): boolean>} Tests by filter id.
 */
export function createHistoryFilterTests({ upwardYears, downwardYears }, getYearlyAmounts) {
  return {
    [LAST_YEAR_ABOVE_AVERAGE_FILTER]: (item) => isLastYearAboveAverage(getYearlyAmounts(item)),
    [UPWARD_TREND_FILTER]: (item) => countRisingYears(getYearlyAmounts(item)) >= upwardYears,
    [DOWNWARD_TREND_FILTER]: (item) => countFallingYears(getYearlyAmounts(item)) >= downwardYears,
  };
}

/**
 * Returns the products that pass every selected filter, sorted by the chosen order.
 *
 * @template Item
 * @param {ReadonlyArray<Item>} items - The whole list.
 * @param {import("./tradeListQuery.js").TradeListQuery} query - The selected filters and sort order.
 * @param {{filterTests: Record<string, function(Item): boolean>, comparators: Record<string, function(Item, Item): number>}} rules - The list's tests by filter id and comparators by sort id.
 * @returns {Item[]} The products to show.
 */
export function searchTradeList(items, query, { filterTests, comparators }) {
  const matching = items.filter((item) => query.filters.every((id) => filterTests[id](item)));
  return matching.sort(comparators[query.sort]);
}
