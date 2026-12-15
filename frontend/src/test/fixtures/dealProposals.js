/**
 * @file Deal proposals for the Import and Export modes, as the pages show them; the tests' fake server turns them into matcher deals.
 *
 * Import deals take their product names from the expected imports and export
 * deals from the products the user can export, so the pages talk about the
 * same products. The fixed tables cover every status, several deals with one
 * country, and one product with several countries.
 */

import { DEAL_SIDES } from "@/features/deal-proposals/dealProposals.js";
import { PRODUCT_NAMES } from "./productNames.js";

const DEAL_CODE_DIGITS = 2;
const FIRST_EXPORT_PRODUCT_NAME_INDEX = 16;

/**
 * Product name index from the side's first product, country, amount, then whether the user and the other country confirmed.
 *
 * @typedef {readonly [number, string, number, boolean, boolean]} FixtureDealRow
 */

/**
 * Import deal fixtures.
 *
 * @type {ReadonlyArray<FixtureDealRow>}
 */
const IMPORT_ROWS = Object.freeze([
  [0, "Brazil", 60, false, false],
  [0, "Canada", 40, false, true],
  [1, "France", 25, true, false],
  [2, "India", 120, true, true],
  [4, "Kenya", 90, false, true],
  [6, "Brazil", 150, false, false],
  [8, "Japan", 30, true, false],
  [9, "Mexico", 200, true, true],
  [12, "France", 75, false, false],
  [14, "Canada", 110, false, true],
]);

/**
 * Export deal fixtures.
 *
 * @type {ReadonlyArray<FixtureDealRow>}
 */
const EXPORT_ROWS = Object.freeze([
  [0, "Germany", 180, false, true],
  [1, "Egypt", 100, false, false],
  [2, "Germany", 45, true, false],
  [4, "Vietnam", 300, true, true],
  [6, "Spain", 220, false, false],
  [6, "Egypt", 130, false, true],
  [9, "Chile", 310, true, false],
  [12, "Spain", 50, true, true],
]);

/**
 * Builds the deals of one side from its rows.
 *
 * @param {ReadonlyArray<FixtureDealRow>} rows - The side's fixture rows.
 * @param {{side: "import" | "export", codePrefix: string, firstProductNameIndex: number}} sideSettings - The side, its deal code prefix and where its product names start.
 * @returns {import("@/features/deal-proposals/dealProposals.js").DealProposal[]} The deals.
 */
function buildSideDeals(rows, { side, codePrefix, firstProductNameIndex }) {
  return rows.map(([productIndex, countryName, amount, isConfirmedByYou, isConfirmedByThem], index) =>
    Object.freeze({
      id: `${codePrefix}${String(index + 1).padStart(DEAL_CODE_DIGITS, "0")}`,
      side,
      countryName,
      productName: PRODUCT_NAMES[firstProductNameIndex + productIndex],
      amount,
      isConfirmedByYou,
      isConfirmedByThem,
    }),
  );
}

/**
 * The deal fixtures of both sides, import deals first.
 *
 * @type {ReadonlyArray<import("@/features/deal-proposals/dealProposals.js").DealProposal>}
 */
export const DEAL_PROPOSAL_FIXTURES = Object.freeze([
  ...buildSideDeals(IMPORT_ROWS, { side: DEAL_SIDES.IMPORT, codePrefix: "DI", firstProductNameIndex: 0 }),
  ...buildSideDeals(EXPORT_ROWS, {
    side: DEAL_SIDES.EXPORT,
    codePrefix: "DE",
    firstProductNameIndex: FIRST_EXPORT_PRODUCT_NAME_INDEX,
  }),
]);
