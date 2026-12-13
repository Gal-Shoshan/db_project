/**
 * @file Filtering and sorting the Export Availability list by offering, yearly export history and amounts.
 *
 * These are pure functions over the list, so the same rules can later be
 * applied to products fetched from an API. Every selected filter must match.
 */

import {
  compareByProductName,
  createHistoryFilterTests,
  mostFirst,
  searchTradeList,
} from "@/features/trade-lists/tradeListSearch.js";
import { getMissingShare } from "@/utils/amountProgress.js";
import { getAmountLeftOfAvailable, getAmountLeftOfOffered } from "./exportAvailability.js";
import { OFFERED_LESS_FILTER } from "./exportAvailabilityConfig.js";

/**
 * Comparators by sort order id.
 *
 * @type {Readonly<Record<string, function(object, object): number>>}
 */
const COMPARATORS = Object.freeze({
  "available-desc": mostFirst((item) => item.availableAmount),
  "offered-desc": mostFirst((item) => item.offeredAmount),
  "left-of-available-desc": mostFirst(getAmountLeftOfAvailable),
  "left-of-available-share-desc": mostFirst((item) => getMissingShare(item.orderedAmount, item.availableAmount)),
  "left-of-offered-desc": mostFirst(getAmountLeftOfOffered),
  "left-of-offered-share-desc": mostFirst((item) => getMissingShare(item.orderedAmount, item.offeredAmount)),
  "name-asc": compareByProductName,
  "name-desc": (left, right) => compareByProductName(right, left),
});

/**
 * Returns a test for each filter id, given the list state for the trend years.
 *
 * @param {import("@/features/trade-lists/tradeListQuery.js").TradeListQuery} query - The list state.
 * @returns {Record<string, function(import("./exportAvailability.js").ExportAvailability): boolean>} Tests by filter id.
 */
const createFilterTests = (query) => ({
  ...createHistoryFilterTests(query, (item) => item.yearlyExports),
  [OFFERED_LESS_FILTER]: (item) => item.offeredAmount < item.availableAmount,
});

/**
 * Returns the products that pass the filters, in the chosen sort order.
 *
 * @param {ReadonlyArray<import("./exportAvailability.js").ExportAvailability>} items - The whole list.
 * @param {import("@/features/trade-lists/tradeListQuery.js").TradeListQuery} query - The filters and sort order.
 * @returns {import("./exportAvailability.js").ExportAvailability[]} The products to show.
 */
export function searchExportAvailability(items, query) {
  return searchTradeList(items, query, { filterTests: createFilterTests(query), comparators: COMPARATORS });
}
