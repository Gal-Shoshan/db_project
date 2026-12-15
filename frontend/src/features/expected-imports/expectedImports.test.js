/**
 * @file Tests for the expected import rules, the list filters and sort orders, the list state in the URL, and the test fixtures.
 */

import { describe, expect, it } from "vitest";
import {
  getAmountLeftOfOrder,
  getAmountLeftToRecommended,
  getMinimumOrderedAmount,
  MAX_ORDERED_AMOUNT,
  withOrderedAmount,
} from "./expectedImports.js";
import {
  DEFAULT_EXPECTED_IMPORT_SORT,
  EXPECTED_IMPORT_LIST_QUERY,
  ORDERED_LESS_FILTER,
  ORDERED_MORE_FILTER,
} from "./expectedImportsConfig.js";
import {
  DEFAULT_TREND_YEARS,
  MAX_TREND_YEARS,
  NO_TRADE_LIST_FILTERS,
  countActiveTradeListFilters,
} from "@/features/trade-lists/tradeListQuery.js";
import {
  DOWNWARD_TREND_FILTER,
  LAST_YEAR_ABOVE_AVERAGE_FILTER,
  UPWARD_TREND_FILTER,
} from "@/features/trade-lists/tradeListSearch.js";
import { countFallingYears, countRisingYears, isLastYearAboveAverage } from "@/utils/yearlyTrends.js";
import { HISTORY_YEARS } from "@/test/fixtures/yearlyAmounts.js";
import { EXPECTED_IMPORT_FIXTURES } from "@/test/fixtures/expectedImports.js";
import { filterExpectedImports, sortExpectedImports } from "./searchExpectedImports.js";

/**
 * Returns an expected import with the given amounts and yearly imports.
 *
 * @param {string} id - Its code.
 * @param {string} productName - Its product name.
 * @param {[number, number, number]} amounts - Recommended, ordered and received units.
 * @param {number[]} yearlyImports - Units imported each year, oldest first.
 * @returns {import("./expectedImports.js").ExpectedImport} The expected import.
 */
const expectedImportOf = (id, productName, [recommendedAmount, orderedAmount, receivedAmount], yearlyImports) => ({
  id,
  productName,
  recommendedAmount,
  orderedAmount,
  receivedAmount,
  yearlyImports,
});

const LAMP = expectedImportOf("EI1", "Lamp", [100, 40, 10], [10, 12, 9, 10, 11, 12]);
const CHAIR = expectedImportOf("EI2", "Chair", [50, 70, 5], [20, 15, 18, 16, 14]);
const DESK = expectedImportOf("EI3", "Desk", [20, 5, 0], [5, 5, 5]);

/**
 * Returns a list state with the given filters and trend years, and the default sort order.
 *
 * @param {string[]} filters - Ids of the filters in use.
 * @param {{upwardYears?: number, downwardYears?: number}} [years] - Trend years; each defaults to DEFAULT_TREND_YEARS.
 * @returns {import("@/features/trade-lists/tradeListQuery.js").TradeListQuery} The list state.
 */
const queryWith = (filters, { upwardYears = DEFAULT_TREND_YEARS, downwardYears = DEFAULT_TREND_YEARS } = {}) => ({
  filters,
  upwardYears,
  downwardYears,
  sort: DEFAULT_EXPECTED_IMPORT_SORT,
});

describe("expected import amounts", () => {
  it("counts what is still to receive to reach the recommended amount, negative when more arrived", () => {
    expect(getAmountLeftToRecommended(LAMP)).toBe(90);
    expect(getAmountLeftToRecommended(expectedImportOf("EI9", "Rug", [10, 20, 15], []))).toBe(-5);
  });

  it("counts the ordered units that have not arrived yet", () => {
    expect(getAmountLeftOfOrder(LAMP)).toBe(30);
    expect(getAmountLeftOfOrder(CHAIR)).toBe(65);
  });

  it("sets the amount ordered without changing the original, down to the amount received and up to 10 million", () => {
    expect(withOrderedAmount(LAMP, 75).orderedAmount).toBe(75);
    expect(LAMP.orderedAmount).toBe(40);
    expect(withOrderedAmount(LAMP, 25).orderedAmount).toBe(25);
    expect(withOrderedAmount(LAMP, 3).orderedAmount).toBe(LAMP.receivedAmount);
    expect(withOrderedAmount(LAMP, MAX_ORDERED_AMOUNT + 1).orderedAmount).toBe(MAX_ORDERED_AMOUNT);
  });

  it("never lowers an amount ordered that is already below the amount received", () => {
    const overReceived = expectedImportOf("EI9", "Rug", [10, 20, 30], []);

    expect(getMinimumOrderedAmount(overReceived)).toBe(20);
    expect(getMinimumOrderedAmount(LAMP)).toBe(10);
  });
});

describe("searchExpectedImports", () => {
  const list = [LAMP, CHAIR, DESK];

  it("keeps everything without filters", () => {
    expect(filterExpectedImports(list, queryWith(NO_TRADE_LIST_FILTERS.filters))).toEqual(list);
  });

  it("filters by last year's demand and by ordering compared with the recommendation", () => {
    expect(filterExpectedImports(list, queryWith([LAST_YEAR_ABOVE_AVERAGE_FILTER]))).toEqual([LAMP]);
    expect(filterExpectedImports(list, queryWith([ORDERED_LESS_FILTER]))).toEqual([LAMP, DESK]);
    expect(filterExpectedImports(list, queryWith([ORDERED_MORE_FILTER]))).toEqual([CHAIR]);
  });

  it("filters by a trend of at least the chosen number of years", () => {
    expect(filterExpectedImports(list, queryWith([UPWARD_TREND_FILTER], { upwardYears: 3 }))).toEqual([LAMP]);
    expect(filterExpectedImports(list, queryWith([UPWARD_TREND_FILTER], { upwardYears: 4 }))).toEqual([]);
    expect(filterExpectedImports(list, queryWith([DOWNWARD_TREND_FILTER], { downwardYears: 1 }))).toEqual([CHAIR]);
    expect(filterExpectedImports(list, queryWith([DOWNWARD_TREND_FILTER], { downwardYears: 3 }))).toEqual([]);
  });

  it("keeps only the products that match every selected filter", () => {
    expect(filterExpectedImports(list, queryWith([ORDERED_LESS_FILTER, UPWARD_TREND_FILTER]))).toEqual([LAMP]);
    expect(filterExpectedImports(list, queryWith([ORDERED_MORE_FILTER, UPWARD_TREND_FILTER]))).toEqual([]);
  });

  it("sorts by the missing share of the recommended and ordered amounts, most first", () => {
    expect(sortExpectedImports(list, "left-to-recommended-share-desc")).toEqual([DESK, CHAIR, LAMP]);
    expect(sortExpectedImports(list, "left-to-order-share-desc")).toEqual([DESK, CHAIR, LAMP]);
  });

  it("sorts by each amount from most to least, and by name both ways", () => {
    expect(sortExpectedImports(list, "recommended-desc")).toEqual([LAMP, CHAIR, DESK]);
    expect(sortExpectedImports(list, "ordered-desc")).toEqual([CHAIR, LAMP, DESK]);
    expect(sortExpectedImports(list, "left-to-recommended-desc")).toEqual([LAMP, CHAIR, DESK]);
    expect(sortExpectedImports(list, "left-to-order-desc")).toEqual([CHAIR, LAMP, DESK]);
    expect(sortExpectedImports(list, "name-asc")).toEqual([CHAIR, DESK, LAMP]);
    expect(sortExpectedImports(list, "name-desc")).toEqual([LAMP, DESK, CHAIR]);
  });
});

describe("expected import list query", () => {
  it("reads known filters, trend years and the sort order, and drops unknown values", () => {
    const params = new URLSearchParams(
      "filter=ordered-less&filter=bogus&filter=upward-trend&upwardYears=7&downwardYears=11&sort=name-desc",
    );
    expect(EXPECTED_IMPORT_LIST_QUERY.parse(params)).toEqual({
      filters: [ORDERED_LESS_FILTER, UPWARD_TREND_FILTER],
      upwardYears: 7,
      downwardYears: DEFAULT_TREND_YEARS,
      sort: "name-desc",
    });
    expect(EXPECTED_IMPORT_LIST_QUERY.parse(new URLSearchParams("sort=bogus&upwardYears=0"))).toEqual(queryWith([]));
  });

  it("writes only values that differ from the defaults, and counts each filter in use", () => {
    const query = queryWith([LAST_YEAR_ABOVE_AVERAGE_FILTER, DOWNWARD_TREND_FILTER], {
      downwardYears: MAX_TREND_YEARS,
    });
    expect(EXPECTED_IMPORT_LIST_QUERY.toSearchParams(query).toString()).toBe(
      "filter=last-year-above-average&filter=downward-trend&downwardYears=10",
    );
    expect(countActiveTradeListFilters(query)).toBe(2);
  });
});

describe("EXPECTED_IMPORT_FIXTURES", () => {
  it("has unique codes and product names, and never more received than ordered", () => {
    expect(new Set(EXPECTED_IMPORT_FIXTURES.map((item) => item.id)).size).toBe(EXPECTED_IMPORT_FIXTURES.length);
    expect(new Set(EXPECTED_IMPORT_FIXTURES.map((item) => item.productName)).size).toBe(EXPECTED_IMPORT_FIXTURES.length);
    EXPECTED_IMPORT_FIXTURES.forEach((item) => expect(item.receivedAmount).toBeLessThanOrEqual(item.orderedAmount));
  });

  it("has a full history of positive whole amounts for every product", () => {
    EXPECTED_IMPORT_FIXTURES.forEach((item) => {
      expect(item.yearlyImports).toHaveLength(HISTORY_YEARS);
      item.yearlyImports.forEach((amount) => expect(Number.isInteger(amount) && amount > 0).toBe(true));
    });
  });

  it("covers rising and falling imports over 1 to 10 years, and both sides of the average", () => {
    const risingYears = EXPECTED_IMPORT_FIXTURES.map((item) => countRisingYears(item.yearlyImports));
    const fallingYears = EXPECTED_IMPORT_FIXTURES.map((item) => countFallingYears(item.yearlyImports));
    expect(risingYears).toContain(1);
    expect(risingYears).toContain(MAX_TREND_YEARS);
    expect(fallingYears).toContain(1);
    expect(fallingYears).toContain(MAX_TREND_YEARS);
    const aboveAverage = EXPECTED_IMPORT_FIXTURES.filter((item) => isLastYearAboveAverage(item.yearlyImports));
    expect(aboveAverage.length).toBeGreaterThan(0);
    expect(aboveAverage.length).toBeLessThan(EXPECTED_IMPORT_FIXTURES.length);
  });

  it("covers ordering less and more than recommended, and more received than recommended", () => {
    expect(EXPECTED_IMPORT_FIXTURES.some((item) => item.orderedAmount < item.recommendedAmount)).toBe(true);
    expect(EXPECTED_IMPORT_FIXTURES.some((item) => item.orderedAmount > item.recommendedAmount)).toBe(true);
    expect(EXPECTED_IMPORT_FIXTURES.some((item) => item.receivedAmount > item.recommendedAmount)).toBe(true);
  });
});
