/**
 * @file Tests for the progress toward a target amount and the missing units.
 */

import { describe, expect, it } from "vitest";
import { getAmountProgress, getMissingAmount, getMissingShare } from "./amountProgress.js";

describe("getAmountProgress", () => {
  it("rounds the reached share down to a whole percent", () => {
    expect(getAmountProgress(54, 120)).toEqual({ percent: 45, isOverTarget: false, label: "45%" });
    expect(getAmountProgress(39, 40)).toEqual({ percent: 97, isOverTarget: false, label: "97%" });
  });

  it("shows 0% when nothing was reached and 100% when exactly the target was reached", () => {
    expect(getAmountProgress(0, 80).label).toBe("0%");
    expect(getAmountProgress(60, 60).label).toBe("100%");
    expect(getAmountProgress(0, 0).label).toBe("0%");
  });

  it("keeps the bar at 100 and shows 100+ when the target was passed", () => {
    expect(getAmountProgress(230, 200)).toEqual({ percent: 100, isOverTarget: true, label: "100+" });
    expect(getAmountProgress(5, 0)).toEqual({ percent: 100, isOverTarget: true, label: "100+" });
  });
});

describe("missing units", () => {
  it("gives the missing units and missing share of a target, negative when it was passed", () => {
    expect(getMissingAmount(54, 120)).toBe(66);
    expect(getMissingAmount(230, 200)).toBe(-30);
    expect(getMissingShare(30, 40)).toBe(0.25);
    expect(getMissingShare(0, 0)).toBe(0);
  });
});
