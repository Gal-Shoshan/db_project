/**
 * @file Number formatting shared across the application (US English, US dollars).
 */

const CURRENCY_FORMATTER = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const COUNT_FORMATTER = new Intl.NumberFormat("en-US");
const COMPACT_COUNT_FORMATTER = new Intl.NumberFormat("en-US", { notation: "compact" });

/**
 * Formats an amount of money in US dollars, with cents.
 *
 * @param {number} amount - Amount in dollars.
 * @returns {string} The formatted amount, for example "$1,299.99".
 */
export function formatCurrency(amount) {
  return CURRENCY_FORMATTER.format(amount);
}

/**
 * Formats a whole number with thousands separators.
 *
 * @param {number} count - The number to format.
 * @returns {string} The formatted number, for example "12,345".
 */
export function formatCount(count) {
  return COUNT_FORMATTER.format(count);
}

/**
 * Formats a whole number in short form, for ruler marks.
 *
 * @param {number} count - The number to format.
 * @returns {string} The formatted number, for example "250", "10K" or "1M".
 */
export function formatCompactCount(count) {
  return COMPACT_COUNT_FORMATTER.format(count);
}
