/**
 * @file Products to export that the tests' fake server returns, in the shape server_api sends.
 *
 * Each one takes a product name from the fixture list, after the names the
 * expected imports use, its amounts from a fixed table, and a yearly export
 * history built with a seeded generator, so the list is the same on every load
 * and in every test. The table covers every case the page shows: nothing
 * offered, nothing ordered, partly and fully ordered, everything already
 * offered, and rising and falling exports over 1 to 10 years.
 */

import { PRODUCT_NAMES } from "./productNames.js";
import { createSeededRandom } from "./seededRandom.js";
import { buildYearlyAmounts } from "./yearlyAmounts.js";

const EXPORT_CODE_DIGITS = 3;
const RANDOM_SEED = 20261214;
const FIRST_PRODUCT_NAME_INDEX = 16;
const RECOMMENDED_YEARS = 5;

/**
 * Available, offered and ordered units of each fixture, then the direction and length in years of the trend that ends last year.
 *
 * @type {ReadonlyArray<readonly [number, number, number, "up" | "down" | "none", number]>}
 */
const SAMPLE_ROWS = Object.freeze([
  [400, 400, 180, "up", 10],
  [250, 100, 0, "down", 3],
  [160, 160, 150, "up", 4],
  [90, 90, 90, "none", 0],
  [300, 0, 0, "up", 2],
  [75, 50, 50, "down", 7],
  [600, 350, 120, "up", 1],
  [60, 60, 25, "down", 1],
  [240, 240, 240, "up", 6],
  [800, 500, 310, "down", 10],
  [150, 40, 10, "none", 0],
  [110, 110, 108, "up", 3],
  [350, 200, 200, "down", 5],
  [50, 0, 0, "up", 8],
  [500, 500, 320, "down", 2],
  [220, 180, 90, "none", 0],
]);

/**
 * Returns the recommended amount the server would send: the average of the five latest years, rounded up.
 *
 * @param {ReadonlyArray<number>} yearlyExports - Units exported each year, oldest first.
 * @returns {number} The recommended units, 0 without years.
 */
function averageOfLatestYears(yearlyExports) {
  const latestYears = yearlyExports.slice(-RECOMMENDED_YEARS);
  const total = latestYears.reduce((sum, amount) => sum + amount, 0);
  return latestYears.length === 0 ? 0 : Math.ceil(total / latestYears.length);
}

/**
 * Formats an export code from its number, for example 1 becomes "EA001".
 *
 * @param {number} number - Export number, from 1.
 * @returns {string} The code.
 */
const formatExportId = (number) => `EA${String(number).padStart(EXPORT_CODE_DIGITS, "0")}`;

/**
 * Builds the fixtures of products the user can export.
 *
 * @returns {import("@/features/export-availability/exportAvailability.js").ExportAvailability[]} The fixtures.
 */
function buildExportAvailabilityFixtures() {
  const random = createSeededRandom(RANDOM_SEED);
  return SAMPLE_ROWS.map(([availableAmount, offeredAmount, orderedAmount, direction, trendYears], index) => {
    const yearlyExports = Object.freeze(buildYearlyAmounts(random, availableAmount, direction, trendYears));
    return Object.freeze({
      id: formatExportId(index + 1),
      productId: formatExportId(index + 1),
      productName: PRODUCT_NAMES[FIRST_PRODUCT_NAME_INDEX + index],
      availableAmount,
      recommendedAmount: averageOfLatestYears(yearlyExports),
      offeredAmount,
      orderedAmount,
      yearlyExports,
    });
  });
}

/**
 * The fixtures of products the user can export.
 *
 * @type {ReadonlyArray<import("@/features/export-availability/exportAvailability.js").ExportAvailability>}
 */
export const EXPORT_AVAILABILITY_FIXTURES = Object.freeze(buildExportAvailabilityFixtures());
