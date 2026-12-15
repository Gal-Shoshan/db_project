/**
 * @file Tests for the flag codes: every country in the database has one, and the flag-icons package has a flag for each.
 */

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { FLAG_CODE_BY_COUNTRY_ID, findFlagCode } from "./countryFlagCodes.js";

const COUNTRIES_FILE = resolve("../tables/countries.csv");
const FLAGS_FOLDER = resolve("node_modules/flag-icons/flags/1x1");

/**
 * Reads the country ids of the countries CSV file that the database loads; paths start from the frontend folder, where the tests run.
 *
 * @returns {string[]} The CountryID of every row.
 */
const readCountryIds = () =>
  readFileSync(COUNTRIES_FILE, "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.slice(0, line.indexOf(",")));

describe("country flag codes", () => {
  it("has a code for every country in the database", () => {
    const countryIds = readCountryIds();

    expect(countryIds.length).toBeGreaterThan(0);
    expect(countryIds.filter((countryId) => findFlagCode(countryId) === null)).toEqual([]);
  });

  it("names only flags that the flag-icons package has", () => {
    const missingFlags = Object.values(FLAG_CODE_BY_COUNTRY_ID).filter(
      (code) => !existsSync(join(FLAGS_FOLDER, `${code}.svg`)),
    );

    expect(missingFlags).toEqual([]);
  });

  it("finds no code for an unknown country", () => {
    expect(findFlagCode("999999")).toBeNull();
  });
});
