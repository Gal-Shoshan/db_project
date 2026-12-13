/**
 * @file Rules for one product the user can export: the range the amount offered can be set to, and how much of the available and offered amounts is still unordered.
 */

import { getMissingAmount } from "@/utils/amountProgress.js";

/**
 * A product the user can export, with how much is available, offered and ordered.
 *
 * @typedef {object} ExportAvailability
 * @property {string} id - Unique code, for example "EA001".
 * @property {string} productName - Name of the product.
 * @property {number} availableAmount - Units the user has available to export.
 * @property {number} offeredAmount - Units already offered to buyers.
 * @property {number} orderedAmount - Units buyers have ordered.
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
 * Returns the product with a new amount offered, kept from the amount ordered up to the available amount.
 *
 * @param {ExportAvailability} item - The product.
 * @param {number} offeredAmount - The new amount offered.
 * @returns {ExportAvailability} A copy with the new amount offered.
 */
export function withOfferedAmount(item, offeredAmount) {
  return { ...item, offeredAmount: Math.min(item.availableAmount, Math.max(item.orderedAmount, offeredAmount)) };
}
