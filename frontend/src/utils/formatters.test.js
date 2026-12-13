/**
 * @file Tests for the shared number formatters.
 */

import { describe, expect, it } from "vitest";
import { formatCount, formatCurrency } from "./formatters.js";

describe("formatters", () => {
  it("formats dollars with cents", () => {
    expect(formatCurrency(1299.99)).toBe("$1,299.99");
  });

  it("formats counts", () => {
    expect(formatCount(12345)).toBe("12,345");
  });
});
