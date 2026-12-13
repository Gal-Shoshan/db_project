/**
 * @file Filtering and sorting the Expected Import list by ordering, yearly import history and amounts.
 *
 * These are pure functions over the list, so the same rules can later be
 * applied to expected imports fetched from an API. Every selected filter must
 * match.
 */

import {
  compareByProductName,
  createHistoryFilterTests,
  mostFirst,
  searchTradeList,
} from "@/features/trade-lists/tradeListSearch.js";
import { getMissingShare } from "@/utils/amountProgress.js";
import { getAmountLeftOfOrder, getAmountLeftToRecommended } from "./expectedImports.js";
import { ORDERED_LESS_FILTER, ORDERED_MORE_FILTER } from "./expectedImportsConfig.js";

/**
 * Comparators by sort order id.
 *
 * @type {Readonly<Record<string, function(object, object): number>>}
 */
const COMPARATORS = Object.freeze({
  "recommended-desc": mostFirst((item) => item.recommendedAmount),
  "ordered-desc": mostFirst((item) => item.orderedAmount),
  "left-to-recommended-desc": mostFirst(getAmountLeftToRecommended),
  "left-to-recommended-share-desc": mostFirst((item) => getMissingShare(item.receivedAmount, item.recommendedAmount)),
  "left-to-order-desc": mostFirst(getAmountLeftOfOrder),
  "left-to-order-share-desc": mostFirst((item) => getMissingShare(item.receivedAmount, item.orderedAmount)),
  "name-asc": compareByProductName,
  "name-desc": (left, right) => compareByProductName(right, left),
});

/**
 * Returns a test for each filter id, given the list state for the trend years.
 *
 * @param {import("@/features/trade-lists/tradeListQuery.js").TradeListQuery} query - The list state.
 * @returns {Record<string, function(import("./expectedImports.js").ExpectedImport): boolean>} Tests by filter id.
 */
const createFilterTests = (query) => ({
  ...createHistoryFilterTests(query, (item) => item.yearlyImports),
  [ORDERED_LESS_FILTER]: (item) => item.orderedAmount < item.recommendedAmount,
  [ORDERED_MORE_FILTER]: (item) => item.orderedAmount > item.recommendedAmount,
});

/**
 * Returns the expected imports that pass every selected filter, in their original order.
 *
 * @param {ReadonlyArray<import("./expectedImports.js").ExpectedImport>} expectedImports - The whole list.
 * @param {import("@/features/trade-lists/tradeListQuery.js").TradeListQuery} query - The selected filters and trend years.
 * @returns {import("./expectedImports.js").ExpectedImport[]} The matching expected imports.
 */
export function filterExpectedImports(expectedImports, query) {
  const filterTests = createFilterTests(query);
  return expectedImports.filter((item) => query.filters.every((id) => filterTests[id](item)));
}

/**
 * Returns a sorted copy of the list.
 *
 * @param {ReadonlyArray<import("./expectedImports.js").ExpectedImport>} expectedImports - The list to sort.
 * @param {string} sortId - Sort order id from the Expected Import sort orders.
 * @returns {import("./expectedImports.js").ExpectedImport[]} The sorted copy.
 */
export function sortExpectedImports(expectedImports, sortId) {
  return [...expectedImports].sort(COMPARATORS[sortId]);
}

/**
 * Returns the expected imports that pass the filters, in the chosen sort order.
 *
 * @param {ReadonlyArray<import("./expectedImports.js").ExpectedImport>} expectedImports - The whole list.
 * @param {import("@/features/trade-lists/tradeListQuery.js").TradeListQuery} query - The filters and sort order.
 * @returns {import("./expectedImports.js").ExpectedImport[]} The expected imports to show.
 */
export function searchExpectedImports(expectedImports, query) {
  return searchTradeList(expectedImports, query, { filterTests: createFilterTests(query), comparators: COMPARATORS });
}
