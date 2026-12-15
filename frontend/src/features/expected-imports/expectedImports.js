/**
 * @file Rules for one expected import: how much is still to receive, and the range the amount ordered can be set to.
 */

import { getMissingAmount } from "@/utils/amountProgress.js";

/** Largest amount ordered the Set order window allows. */
export const MAX_ORDERED_AMOUNT = 10_000_000;

/**
 * A product the user expects to import, with how much is recommended, ordered and received.
 *
 * @typedef {object} ExpectedImport
 * @property {string} id - Unique code; the server uses the product id.
 * @property {string} productId - Product to order.
 * @property {string} productName - Name of the product.
 * @property {number} recommendedAmount - Units the user should import: the yearly average of past imports.
 * @property {number} orderedAmount - Units already ordered and not cancelled.
 * @property {number} receivedAmount - Units already received: deals both sides approved.
 * @property {ReadonlyArray<number>} yearlyImports - Units imported in each past year, oldest first; the last entry is last year.
 */

/**
 * Returns how many units are still to receive to reach the recommended amount: the recommended amount minus the amount received.
 *
 * @param {ExpectedImport} expectedImport - The expected import.
 * @returns {number} The units still to receive, negative when more arrived.
 */
export function getAmountLeftToRecommended(expectedImport) {
  return getMissingAmount(expectedImport.receivedAmount, expectedImport.recommendedAmount);
}

/**
 * Returns how many ordered units have not arrived yet: the amount ordered minus the amount received.
 *
 * @param {ExpectedImport} expectedImport - The expected import.
 * @returns {number} The units still to arrive, negative when more arrived than ordered.
 */
export function getAmountLeftOfOrder(expectedImport) {
  return getMissingAmount(expectedImport.receivedAmount, expectedImport.orderedAmount);
}

/**
 * Returns the lowest amount ordered that can be set: the amount received, which approved deals closed.
 *
 * When less is ordered than was received, the amount ordered cannot be
 * lowered at all, so the current amount is the lowest.
 *
 * @param {ExpectedImport} expectedImport - The expected import.
 * @returns {number} The lowest amount ordered.
 */
export function getMinimumOrderedAmount(expectedImport) {
  return Math.min(expectedImport.receivedAmount, expectedImport.orderedAmount);
}

/**
 * Returns the expected import with a new amount ordered, kept from the lowest amount ordered up to MAX_ORDERED_AMOUNT.
 *
 * @param {ExpectedImport} expectedImport - The expected import.
 * @param {number} orderedAmount - The new amount ordered.
 * @returns {ExpectedImport} A copy with the new amount ordered.
 */
export function withOrderedAmount(expectedImport, orderedAmount) {
  const keptAmount = Math.min(MAX_ORDERED_AMOUNT, Math.max(getMinimumOrderedAmount(expectedImport), orderedAmount));
  return { ...expectedImport, orderedAmount: keptAmount };
}
