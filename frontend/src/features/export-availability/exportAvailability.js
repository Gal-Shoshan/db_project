/**
 * @file Rules for one product the user can export: the range the amount offered can be set to, and how much of the available and offered amounts is still unordered.
 */

import { getMissingAmount } from "@/utils/amountProgress.js";

/**
 * A product the user can export, with how much is available, recommended, offered and ordered.
 *
 * @typedef {object} ExportAvailability
 * @property {string} id - Unique code; the server uses the product id.
 * @property {string} productId - Product to offer.
 * @property {string} productName - Name of the product.
 * @property {number} availableAmount - Units the user has available to export: the production of the latest year with data.
 * @property {number} recommendedAmount - Units the user should offer: the average production of the five latest years with data.
 * @property {number} offeredAmount - Units already offered to buyers and not cancelled.
 * @property {number} orderedAmount - Units buyers have ordered: deals both sides approved.
 * @property {ReadonlyArray<number>} yearlyExports - Units exported in each past year, oldest first; the last entry is last year.
 */

/**
 * Returns how many available units buyers have not ordered: the available amount minus the amount ordered.
 *
 * @param {ExportAvailability} item - The product.
 * @returns {number} The unordered units, negative when more was ordered than is available.
 */
export function getAmountLeftOfAvailable(item) {
  return getMissingAmount(item.orderedAmount, item.availableAmount);
}

/**
 * Returns how many offered units buyers have not ordered: the amount offered minus the amount ordered.
 *
 * @param {ExportAvailability} item - The product.
 * @returns {number} The unordered units, negative when more was ordered than offered.
 */
export function getAmountLeftOfOffered(item) {
  return getMissingAmount(item.orderedAmount, item.offeredAmount);
}

/**
 * Returns the lowest amount offered that can be set: the ordered amount, which approved deals closed.
 *
 * When less is offered than was ordered, the amount offered cannot be
 * lowered at all, so the current amount is the lowest.
 *
 * @param {ExportAvailability} item - The product.
 * @returns {number} The lowest amount offered.
 */
export function getMinimumOfferedAmount(item) {
  return Math.min(item.orderedAmount, item.offeredAmount);
}

/**
 * Returns the product with a new amount offered, kept from the lowest amount offered up to the available amount.
 *
 * When more is offered than is available, the larger amount is the top.
 *
 * @param {ExportAvailability} item - The product.
 * @param {number} offeredAmount - The new amount offered.
 * @returns {ExportAvailability} A copy with the new amount offered.
 */
export function withOfferedAmount(item, offeredAmount) {
  const largestAmount = Math.max(item.availableAmount, item.offeredAmount);
  return { ...item, offeredAmount: Math.min(largestAmount, Math.max(getMinimumOfferedAmount(item), offeredAmount)) };
}
