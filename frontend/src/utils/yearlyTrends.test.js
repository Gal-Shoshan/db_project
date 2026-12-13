/**
 * @file Tests for the rules over a yearly history of amounts.
 */

import { describe, expect, it } from "vitest";
import { countFallingYears, countRisingYears, isLastYearAboveAverage } from "./yearlyTrends.js";

const RISING_THREE_YEARS = [10, 12, 9, 10, 11, 12];
const FALLING_TWO_YEARS = [20, 15, 18, 16, 14];
const FLAT = [5, 5, 5];

describe("yearly trends", () => {
  it("compares last year with the average of the years before it", () => {
    expect(isLastYearAboveAverage(RISING_THREE_YEARS)).toBe(true);
    expect(isLastYearAboveAverage(FALLING_TWO_YEARS)).toBe(false);
    expect(isLastYearAboveAverage(FLAT)).toBe(false);
    expect(isLastYearAboveAverage([7])).toBe(false);
  });

  it("counts the years in a row, ending last year, that rose or fell", () => {
    expect(countRisingYears(RISING_THREE_YEARS)).toBe(3);
    expect(countFallingYears(RISING_THREE_YEARS)).toBe(0);
    expect(countFallingYears(FALLING_TWO_YEARS)).toBe(2);
    expect(countRisingYears(FLAT)).toBe(0);
    expect(countFallingYears(FLAT)).toBe(0);
    expect(countRisingYears([1, 2, 3, 4])).toBe(3);
  });
});
