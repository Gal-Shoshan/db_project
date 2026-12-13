/**
 * @file Sample products the user can export, used until they come from an API.
 *
 * Each one takes a product name from the sample catalog, after the names the
 * expected imports use, its amounts from a fixed table, and a yearly export
 * history built with a seeded generator, so the list is the same on every load
 * and in every test. The table covers every case the page shows: nothing
 * offered, nothing ordered, partly and fully ordered, everything already
 * offered, and rising and falling exports over 1 to 10 years.
 */

import { DISTINCT_PRODUCT_NAMES } from "@/features/catalog/sampleProducts.js";
import { buildYearlyAmounts } from "@/utils/sampleYearlyAmounts.js";
import { createSeededRandom } from "@/utils/seededRandom.js";

const EXPORT_CODE_DIGITS = 3;
const RANDOM_SEED = 20261214;
const FIRST_PRODUCT_NAME_INDEX = 16;

/**
 * Available, offered and ordered units of each sample, then the direction and length in years of the trend that ends last year.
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
 * Formats an export code from its number, for example 1 becomes "EA001".
 *
 * @param {number} number - Export number, from 1.
 * @returns {string} The code.
 */
const formatExportId = (number) => `EA${String(number).padStart(EXPORT_CODE_DIGITS, "0")}`;

/**
 * Builds the sample products the user can export.
 *
 * @returns {import("./exportAvailability.js").ExportAvailability[]} The samples.
 */
function buildSampleExportAvailability() {
  const random = createSeededRandom(RANDOM_SEED);
  return SAMPLE_ROWS.map(([availableAmount, offeredAmount, orderedAmount, direction, trendYears], index) =>
    Object.freeze({
      id: formatExportId(index + 1),
      productName: DISTINCT_PRODUCT_NAMES[FIRST_PRODUCT_NAME_INDEX + index],
      availableAmount,
      offeredAmount,
      orderedAmount,
      yearlyExports: Object.freeze(buildYearlyAmounts(random, availableAmount, direction, trendYears)),
    }),
  );
}

/**
 * The sample products the user can export.
 *
 * @type {ReadonlyArray<import("./exportAvailability.js").ExportAvailability>}
 */
export const SAMPLE_EXPORT_AVAILABILITY = Object.freeze(buildSampleExportAvailability());
