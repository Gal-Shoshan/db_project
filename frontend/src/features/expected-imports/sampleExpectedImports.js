/**
 * @file Sample expected imports, used until they come from an API.
 *
 * Each one takes a product name from the sample catalog, in catalog order and
 * skipping repeated names, its amounts from a fixed table, and a yearly import
 * history built with a seeded generator, so the list is the same on every load
 * and in every test. The table covers every case the page shows: nothing
 * ordered, nothing received, partly and fully received, more received than
 * recommended, and rising and falling imports over 1 to 10 years.
 */

import { DISTINCT_PRODUCT_NAMES } from "@/features/catalog/sampleProducts.js";
import { buildYearlyAmounts } from "@/utils/sampleYearlyAmounts.js";
import { createSeededRandom } from "@/utils/seededRandom.js";

const EXPECTED_IMPORT_CODE_DIGITS = 3;
const RANDOM_SEED = 20261213;

/**
 * Recommended, ordered and received units of each sample, then the direction and length in years of the trend that ends last year.
 *
 * @type {ReadonlyArray<readonly [number, number, number, "up" | "down" | "none", number]>}
 */
const SAMPLE_ROWS = Object.freeze([
  [120, 120, 54, "up", 10],
  [80, 40, 0, "down", 3],
  [200, 260, 230, "up", 4],
  [60, 60, 60, "none", 0],
  [150, 0, 0, "up", 2],
  [45, 30, 30, "down", 7],
  [300, 180, 95, "up", 1],
  [25, 25, 12, "down", 1],
  [90, 110, 110, "up", 6],
  [500, 350, 210, "down", 10],
  [70, 20, 5, "none", 0],
  [40, 40, 39, "up", 3],
  [180, 90, 90, "down", 5],
  [35, 0, 0, "up", 8],
  [220, 220, 150, "down", 2],
  [100, 130, 40, "none", 0],
]);

/**
 * Formats an expected import code from its number, for example 1 becomes "EI001".
 *
 * @param {number} number - Expected import number, from 1.
 * @returns {string} The code.
 */
const formatExpectedImportId = (number) => `EI${String(number).padStart(EXPECTED_IMPORT_CODE_DIGITS, "0")}`;

/**
 * Builds the sample expected imports.
 *
 * @returns {import("./expectedImports.js").ExpectedImport[]} The samples.
 */
function buildSampleExpectedImports() {
  const random = createSeededRandom(RANDOM_SEED);
  return SAMPLE_ROWS.map(([recommendedAmount, orderedAmount, receivedAmount, direction, trendYears], index) =>
    Object.freeze({
      id: formatExpectedImportId(index + 1),
      productName: DISTINCT_PRODUCT_NAMES[index],
      recommendedAmount,
      orderedAmount,
      receivedAmount,
      yearlyImports: Object.freeze(buildYearlyAmounts(random, recommendedAmount, direction, trendYears)),
    }),
  );
}

/**
 * The sample expected imports.
 *
 * @type {ReadonlyArray<import("./expectedImports.js").ExpectedImport>}
 */
export const SAMPLE_EXPECTED_IMPORTS = Object.freeze(buildSampleExpectedImports());
