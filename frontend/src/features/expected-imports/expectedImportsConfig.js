/**
 * @file Fixed settings of the Expected Import list: its filters and sort orders, and the codec that keeps them in the URL.
 */

import { createTradeListQueryCodec } from "@/features/trade-lists/tradeListQuery.js";
import {
  DOWNWARD_TREND_FILTER,
  LAST_YEAR_ABOVE_AVERAGE_FILTER,
  UPWARD_TREND_FILTER,
} from "@/features/trade-lists/tradeListSearch.js";

/** Filter id: less was ordered than recommended. */
export const ORDERED_LESS_FILTER = "ordered-less";

/** Filter id: more was ordered than recommended. */
export const ORDERED_MORE_FILTER = "ordered-more";

/**
 * On/off filters, by group, in display order.
 *
 * @type {ReadonlyArray<{legend: string, filters: ReadonlyArray<{id: string, label: string}>}>}
 */
const FILTER_GROUPS = Object.freeze([
  { legend: "Demand", filters: [{ id: LAST_YEAR_ABOVE_AVERAGE_FILTER, label: "Last year needed more than average" }] },
  {
    legend: "Ordering",
    filters: [
      { id: ORDERED_LESS_FILTER, label: "Ordered less than recommended" },
      { id: ORDERED_MORE_FILTER, label: "Ordered more than recommended" },
    ],
  },
]);

/**
 * Trend filters, in display order; each has its own number of years.
 *
 * @type {ReadonlyArray<{id: string, label: string, yearsKey: "upwardYears" | "downwardYears"}>}
 */
const TREND_FILTERS = Object.freeze([
  { id: UPWARD_TREND_FILTER, label: "Imports on an upward trend", yearsKey: "upwardYears" },
  { id: DOWNWARD_TREND_FILTER, label: "Imports on a downward trend", yearsKey: "downwardYears" },
]);

/**
 * Sort orders, in display order; the first one is the default.
 *
 * @type {ReadonlyArray<{id: string, label: string}>}
 */
const SORT_OPTIONS = Object.freeze([
  { id: "recommended-desc", label: "Recommended Amount: Most First" },
  { id: "ordered-desc", label: "Amount Ordered: Most First" },
  { id: "left-to-recommended-desc", label: "Left to Recommended: Most First" },
  { id: "left-to-recommended-share-desc", label: "Left to Recommended (%): Most First" },
  { id: "left-to-order-desc", label: "Left to Order: Most First" },
  { id: "left-to-order-share-desc", label: "Left to Order (%): Most First" },
  { id: "name-asc", label: "Product Name: A to Z" },
  { id: "name-desc", label: "Product Name: Z to A" },
]);

/** Sort order used when none is chosen. */
export const DEFAULT_EXPECTED_IMPORT_SORT = SORT_OPTIONS[0].id;

/**
 * The filters and sort orders the Expected Import page offers.
 *
 * @type {import("@/features/trade-lists/components/TradeListControls/TradeListControls.jsx").TradeListSettings}
 */
export const EXPECTED_IMPORT_LIST_SETTINGS = Object.freeze({
  filterGroups: FILTER_GROUPS,
  trendFilters: TREND_FILTERS,
  sortOptions: SORT_OPTIONS,
});

/** Reads and writes the Expected Import list's state in the URL. */
export const EXPECTED_IMPORT_LIST_QUERY = createTradeListQueryCodec({
  filterIds: [...FILTER_GROUPS.flatMap((group) => group.filters), ...TREND_FILTERS].map((filter) => filter.id),
  sortIds: SORT_OPTIONS.map((option) => option.id),
  defaultSort: DEFAULT_EXPECTED_IMPORT_SORT,
});
