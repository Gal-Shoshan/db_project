/**
 * @file Tests for converting between amounts and ruler positions, the ruler's marks, and typed amounts.
 */

import { describe, expect, it } from "vitest";
import {
  LOG_POSITIONS,
  describeRange,
  fromPosition,
  getRulerMarks,
  parseTypedAmount,
  toFraction,
  toPosition,
} from "./rulerScale.js";

const LINEAR = Object.freeze({ min: 50, max: 250, scale: "linear" });
const LOG = Object.freeze({ min: 0, max: 10_000_000, scale: "log" });

describe("linear ruler", () => {
  it("uses the amount as its position and keeps positions within the range", () => {
    expect(toPosition(120, LINEAR)).toBe(120);
    expect(fromPosition(120, LINEAR)).toBe(120);
    expect(fromPosition(400, LINEAR)).toBe(250);
    expect(toFraction(150, LINEAR)).toBe(0.5);
  });

  it("marks min, max and three even steps between", () => {
    expect(getRulerMarks(LINEAR).map((mark) => mark.amount)).toEqual([50, 100, 150, 200, 250]);
  });
});

describe("logarithmic ruler", () => {
  it("runs from min at position 0 to max at the last position", () => {
    expect(fromPosition(0, LOG)).toBe(0);
    expect(fromPosition(LOG_POSITIONS, LOG)).toBe(10_000_000);
    expect(toPosition(10_000_000, LOG)).toBe(LOG_POSITIONS);
  });

  it("gives small amounts enough room to pick them by dragging", () => {
    const position = toPosition(54, LOG);
    expect(fromPosition(position, LOG)).toBeGreaterThanOrEqual(53);
    expect(fromPosition(position, LOG)).toBeLessThanOrEqual(55);
    expect(Math.abs(fromPosition(position + 1, LOG) - fromPosition(position, LOG))).toBeLessThanOrEqual(2);
  });

  it("marks min, each power of 10 and max, leaving out marks too close to a neighbor", () => {
    expect(getRulerMarks(LOG).map((mark) => mark.amount)).toEqual([
      0, 10, 100, 1000, 10_000, 100_000, 1_000_000, 10_000_000,
    ]);
    expect(getRulerMarks({ min: 12, max: 10_000_000, scale: "log" }).map((mark) => mark.amount)).toEqual([
      12, 100, 1000, 10_000, 100_000, 1_000_000, 10_000_000,
    ]);
  });

  it("puts everything at the start when min equals max", () => {
    expect(toFraction(30, { min: 30, max: 30, scale: "log" })).toBe(0);
    expect(getRulerMarks({ min: 30, max: 30, scale: "linear" }).map((mark) => mark.amount)).toEqual([30]);
  });
});

describe("typed amounts", () => {
  it("accepts typed digits within the range and names the range otherwise", () => {
    expect(parseTypedAmount("120", LINEAR)).toEqual({ amount: 120, error: null });
    expect(parseTypedAmount("50", LINEAR)).toEqual({ amount: 50, error: null });
    ["", "49", "251"].forEach((digits) =>
      expect(parseTypedAmount(digits, LINEAR)).toEqual({ amount: null, error: describeRange(LINEAR) }),
    );
    expect(describeRange(LOG)).toBe("Enter a whole number from 0 to 10,000,000.");
  });
});
