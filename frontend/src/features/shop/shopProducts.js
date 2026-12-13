/**
 * @file Product codes of the user's shop.
 */

const PRODUCT_CODE_PREFIX = "S";
const PRODUCT_CODE_DIGITS = 4;

/**
 * Returns the shop's product code for a running number.
 *
 * @param {number} productNumber - Running number of the product, from 1.
 * @returns {string} The product code, for example "S0001".
 */
export function formatShopProductId(productNumber) {
  return `${PRODUCT_CODE_PREFIX}${String(productNumber).padStart(PRODUCT_CODE_DIGITS, "0")}`;
}
