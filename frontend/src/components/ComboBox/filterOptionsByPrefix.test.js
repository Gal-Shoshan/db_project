/**
 * @file Tests for the combo box's filter: only options that start with the typed text, ignoring case.
 */

import { describe, expect, it } from "vitest";
import { filterOptionsByPrefix } from "./filterOptionsByPrefix.js";

const COUNTRIES = Object.freeze(["Iceland", "India", "Iran", "Israel", "Italy", "Paris Islands", "Isle of Man"]);

describe("filterOptionsByPrefix", () => {
  it("keeps only the options whose name starts with the typed text, ignoring case", () => {
    expect(filterOptionsByPrefix(COUNTRIES, "is")).toEqual(["Israel", "Isle of Man"]);
    expect(filterOptionsByPrefix(COUNTRIES, "IS")).toEqual(["Israel", "Isle of Man"]);
    expect(filterOptionsByPrefix(COUNTRIES, "isr")).toEqual(["Israel"]);
  });

  it("does not match text in the middle of a name", () => {
    expect(filterOptionsByPrefix(COUNTRIES, "land")).toEqual([]);
  });

  it("keeps every option for empty text, and ignores spaces before the text", () => {
    expect(filterOptionsByPrefix(COUNTRIES, "")).toEqual(COUNTRIES);
    expect(filterOptionsByPrefix(COUNTRIES, "  it")).toEqual(["Italy"]);
  });
});
