/**
 * @file Fixed settings of the Export Availability list: its filters and sort orders, and the codec that keeps them in the URL.
 */

import { createTradeListQueryCodec } from "@/features/trade-lists/tradeListQuery.js";
import {
  DOWNWARD_TREND_FILTER,
  LAST_YEAR_ABOVE_AVERAGE_FILTER,
  UPWARD_TREND_FILTER,
} from "@/features/trade-lists/tradeListSearch.js";

/** Filter id: less was offered than is available. */
export const OFFERED_LESS_FILTER = "offered-less";

/**
 * On/off filters, by group, in display order.
 *
 * @type {ReadonlyArray<{legend: string, filters: ReadonlyArray<{id: string, label: string}>}>}
 */
const FILTER_GROUPS = Object.freeze([
  {
    legend: "Demand",
    filters: [{ id: LAST_YEAR_ABOVE_AVERAGE_FILTER, label: "Last year exported more than average" }],
  },
  {
    legend: "Offering",
    filters: [{ id: OFFERED_LESS_FILTER, label: "Offered less than available" }],
  },
]);

/**
 * Trend filters, in display order; each has its own number of years.
 *
 * @type {ReadonlyArray<{id: string, label: string, yearsKey: "upwardYears" | "downwardYears"}>}
 */
const TREND_FILTERS = Object.freeze([
  { id: UPWARD_TREND_FILTER, label: "Exports on an upward trend", yearsKey: "upwardYears" },
  { id: DOWNWARD_TREND_FILTER, label: "Exports on a downward trend", yearsKey: "downwardYears" },
]);

/**
 * Sort orders, in display order; the first one is the default.
 *
 * @type {ReadonlyArray<{id: string, label: string}>}
 */
const SORT_OPTIONS = Object.freeze([
  { id: "available-desc", label: "Available Amount: Most First" },
  { id: "offered-desc", label: "Offered Amount: Most First" },
  { id: "left-of-available-desc", label: "Left of Available: Most First" },
  { id: "left-of-available-share-desc", label: "Left of Available (%): Most First" },
  { id: "left-of-offered-desc", label: "Left of Offered: Most First" },
  { id: "left-of-offered-share-desc", label: "Left of Offered (%): Most First" },
  { id: "name-asc", label: "Product Name: A to Z" },
  { id: "name-desc", label: "Product Name: Z to A" },
]);

/** Sort order used when none is chosen. */
export const DEFAULT_EXPORT_AVAILABILITY_SORT = SORT_OPTIONS[0].id;

/**
 * The filters and sort orders the Export Availability page offers.
 *
 * @type {import("@/features/trade-lists/components/TradeListControls/TradeListControls.jsx").TradeListSettings}
 */
export const EXPORT_AVAILABILITY_LIST_SETTINGS = Object.freeze({
  filterGroups: FILTER_GROUPS,
  trendFilters: TREND_FILTERS,
  sortOptions: SORT_OPTIONS,
});

/** Reads and writes the Export Availability list's state in the URL. */
export const EXPORT_AVAILABILITY_LIST_QUERY = createTradeListQueryCodec({
  filterIds: [...FILTER_GROUPS.flatMap((group) => group.filters), ...TREND_FILTERS].map((filter) => filter.id),
  sortIds: SORT_OPTIONS.map((option) => option.id),
  defaultSort: DEFAULT_EXPORT_AVAILABILITY_SORT,
});
