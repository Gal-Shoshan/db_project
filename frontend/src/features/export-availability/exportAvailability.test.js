/**
 * @file Tests for the export availability rules, the list filters and sort orders, the list state in the URL, and the test fixtures.
 */

import { describe, expect, it } from "vitest";
import {
  DEFAULT_TREND_YEARS,
  MAX_TREND_YEARS,
  countActiveTradeListFilters,
} from "@/features/trade-lists/tradeListQuery.js";
import {
  DOWNWARD_TREND_FILTER,
  LAST_YEAR_ABOVE_AVERAGE_FILTER,
  UPWARD_TREND_FILTER,
} from "@/features/trade-lists/tradeListSearch.js";
import { HISTORY_YEARS } from "@/test/fixtures/yearlyAmounts.js";
import { countFallingYears, countRisingYears } from "@/utils/yearlyTrends.js";
import {
  getAmountLeftOfAvailable,
  getAmountLeftOfOffered,
  getMinimumOfferedAmount,
  withOfferedAmount,
} from "./exportAvailability.js";
import {
  DEFAULT_EXPORT_AVAILABILITY_SORT,
  EXPORT_AVAILABILITY_LIST_QUERY,
  OFFERED_LESS_FILTER,
} from "./exportAvailabilityConfig.js";
import { EXPORT_AVAILABILITY_FIXTURES } from "@/test/fixtures/exportAvailability.js";
import { searchExportAvailability } from "./searchExportAvailability.js";

/**
 * Returns a product with the given amounts and yearly exports.
 *
 * @param {string} id - Its code.
 * @param {string} productName - Its product name.
 * @param {[number, number, number]} amounts - Available, offered and ordered units.
 * @param {number[]} yearlyExports - Units exported each year, oldest first.
 * @returns {import("./exportAvailability.js").ExportAvailability} The product.
 */
const itemOf = (id, productName, [availableAmount, offeredAmount, orderedAmount], yearlyExports) => ({
  id,
  productName,
  availableAmount,
  offeredAmount,
  orderedAmount,
  yearlyExports,
});

const WHEAT = itemOf("EA1", "Wheat", [100, 40, 10], [10, 12, 9, 10, 11, 12]);
const COTTON = itemOf("EA2", "Cotton", [50, 50, 5], [20, 15, 18, 16, 14]);
const BARLEY = itemOf("EA3", "Barley", [20, 5, 0], [5, 5, 5]);
const LIST = [WHEAT, COTTON, BARLEY];

/**
 * Returns a list state with the given filters, trend years and sort order.
 *
 * @param {string[]} filters - Ids of the filters in use.
 * @param {Partial<import("@/features/trade-lists/tradeListQuery.js").TradeListQuery>} [overrides] - Other values to use.
 * @returns {import("@/features/trade-lists/tradeListQuery.js").TradeListQuery} The list state.
 */
const queryWith = (filters, overrides = {}) => ({
  filters,
  upwardYears: DEFAULT_TREND_YEARS,
  downwardYears: DEFAULT_TREND_YEARS,
  sort: DEFAULT_EXPORT_AVAILABILITY_SORT,
  ...overrides,
});

/**
 * Returns the product codes of a search, in order.
 *
 * @param {import("@/features/trade-lists/tradeListQuery.js").TradeListQuery} query - The list state.
 * @returns {string[]} The codes.
 */
const searchIds = (query) => searchExportAvailability(LIST, query).map((item) => item.id);

describe("export availability rules", () => {
  it("counts the available and offered units that buyers have not ordered", () => {
    expect(getAmountLeftOfAvailable(WHEAT)).toBe(90);
    expect(getAmountLeftOfOffered(WHEAT)).toBe(30);
    expect(getAmountLeftOfOffered(itemOf("EA9", "Rye", [10, 10, 15], []))).toBe(-5);
  });

  it("sets the amount offered without changing the original, down to the ordered amount and up to the available amount", () => {
    expect(withOfferedAmount(WHEAT, 75).offeredAmount).toBe(75);
    expect(WHEAT.offeredAmount).toBe(40);
    expect(withOfferedAmount(WHEAT, 25).offeredAmount).toBe(25);
    expect(withOfferedAmount(WHEAT, 3).offeredAmount).toBe(WHEAT.orderedAmount);
    expect(withOfferedAmount(WHEAT, 500).offeredAmount).toBe(WHEAT.availableAmount);
    expect(getMinimumOfferedAmount(WHEAT)).toBe(10);
  });
});

describe("searchExportAvailability", () => {
  it("filters by last year's exports, by offering compared with availability, and by trends", () => {
    expect(searchIds(queryWith([]))).toEqual(["EA1", "EA2", "EA3"]);
    expect(searchIds(queryWith([LAST_YEAR_ABOVE_AVERAGE_FILTER]))).toEqual(["EA1"]);
    expect(searchIds(queryWith([OFFERED_LESS_FILTER]))).toEqual(["EA1", "EA3"]);
    expect(searchIds(queryWith([UPWARD_TREND_FILTER], { upwardYears: 3 }))).toEqual(["EA1"]);
    expect(searchIds(queryWith([UPWARD_TREND_FILTER], { upwardYears: 4 }))).toEqual([]);
    expect(searchIds(queryWith([DOWNWARD_TREND_FILTER], { downwardYears: 2 }))).toEqual(["EA2"]);
    expect(searchIds(queryWith([OFFERED_LESS_FILTER, UPWARD_TREND_FILTER]))).toEqual(["EA1"]);
  });

  it("sorts by each amount and missing share from most to least, and by name both ways", () => {
    expect(searchIds(queryWith([], { sort: "available-desc" }))).toEqual(["EA1", "EA2", "EA3"]);
    expect(searchIds(queryWith([], { sort: "offered-desc" }))).toEqual(["EA2", "EA1", "EA3"]);
    expect(searchIds(queryWith([], { sort: "left-of-available-desc" }))).toEqual(["EA1", "EA2", "EA3"]);
    expect(searchIds(queryWith([], { sort: "left-of-available-share-desc" }))).toEqual(["EA3", "EA2", "EA1"]);
    expect(searchIds(queryWith([], { sort: "left-of-offered-desc" }))).toEqual(["EA2", "EA1", "EA3"]);
    expect(searchIds(queryWith([], { sort: "left-of-offered-share-desc" }))).toEqual(["EA3", "EA2", "EA1"]);
    expect(searchIds(queryWith([], { sort: "name-asc" }))).toEqual(["EA3", "EA2", "EA1"]);
    expect(searchIds(queryWith([], { sort: "name-desc" }))).toEqual(["EA1", "EA2", "EA3"]);
  });
});

describe("export availability list query", () => {
  it("reads known filters, trend years and the sort order, and writes back only what differs from the defaults", () => {
    const params = new URLSearchParams("filter=offered-less&filter=offered-more&downwardYears=10&sort=offered-desc");
    const query = EXPORT_AVAILABILITY_LIST_QUERY.parse(params);
    expect(query).toEqual(queryWith([OFFERED_LESS_FILTER], { downwardYears: MAX_TREND_YEARS, sort: "offered-desc" }));
    expect(EXPORT_AVAILABILITY_LIST_QUERY.toSearchParams(query).toString()).toBe(
      "filter=offered-less&downwardYears=10&sort=offered-desc",
    );
    expect(countActiveTradeListFilters(query)).toBe(1);
  });
});

describe("EXPORT_AVAILABILITY_FIXTURES", () => {
  it("has unique codes and product names, with a full history of positive whole amounts", () => {
    expect(new Set(EXPORT_AVAILABILITY_FIXTURES.map((item) => item.id)).size).toBe(EXPORT_AVAILABILITY_FIXTURES.length);
    expect(new Set(EXPORT_AVAILABILITY_FIXTURES.map((item) => item.productName)).size).toBe(
      EXPORT_AVAILABILITY_FIXTURES.length,
    );
    EXPORT_AVAILABILITY_FIXTURES.forEach((item) => {
      expect(item.yearlyExports).toHaveLength(HISTORY_YEARS);
      item.yearlyExports.forEach((amount) => expect(Number.isInteger(amount) && amount > 0).toBe(true));
    });
  });

  it("never offers more than is available, nor has more ordered than offered", () => {
    EXPORT_AVAILABILITY_FIXTURES.forEach((item) => {
      expect(item.offeredAmount).toBeLessThanOrEqual(item.availableAmount);
      expect(item.orderedAmount).toBeLessThanOrEqual(item.offeredAmount);
    });
  });

  it("covers offering less than available, everything offered, and trends of 1 to 10 years", () => {
    expect(EXPORT_AVAILABILITY_FIXTURES.some((item) => item.offeredAmount < item.availableAmount)).toBe(true);
    expect(EXPORT_AVAILABILITY_FIXTURES.some((item) => item.offeredAmount === item.availableAmount)).toBe(true);
    const risingYears = EXPORT_AVAILABILITY_FIXTURES.map((item) => countRisingYears(item.yearlyExports));
    const fallingYears = EXPORT_AVAILABILITY_FIXTURES.map((item) => countFallingYears(item.yearlyExports));
    expect(risingYears).toContain(1);
    expect(risingYears).toContain(MAX_TREND_YEARS);
    expect(fallingYears).toContain(1);
    expect(fallingYears).toContain(MAX_TREND_YEARS);
  });
});
