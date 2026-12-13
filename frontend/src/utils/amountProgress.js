/**
 * @file How far an amount, such as units received or ordered, has come toward a target amount, and how much of the target is still missing.
 */

/**
 * How much of a target amount has been reached.
 *
 * @typedef {object} AmountProgress
 * @property {number} percent - Whole percent reached, from 0 to 100; it stays at 100 when the target was passed.
 * @property {boolean} isOverTarget - Whether the amount passed the target.
 * @property {string} label - Percent as shown, for example "45%", or "100+" when the target was passed.
 */

const FULL_PERCENT = 100;
const OVER_TARGET_LABEL = "100+";

/**
 * Returns how much of a target amount the reached amount covers.
 *
 * The percent is rounded down, so 100% shows only when the whole target is
 * reached. A target of 0 counts as passed once the amount is above 0.
 *
 * @param {number} reachedAmount - Units reached so far, such as units received.
 * @param {number} targetAmount - Units the progress is measured against.
 * @returns {AmountProgress} The progress.
 */
export function getAmountProgress(reachedAmount, targetAmount) {
  if (reachedAmount > targetAmount) {
    return { percent: FULL_PERCENT, isOverTarget: true, label: OVER_TARGET_LABEL };
  }
  const percent = targetAmount > 0 ? Math.floor((reachedAmount / targetAmount) * FULL_PERCENT) : 0;
  return { percent, isOverTarget: false, label: `${percent}%` };
}

/**
 * Returns how many units are still missing from a target amount: the target minus the reached amount, which is negative when the target was passed.
 *
 * @param {number} reachedAmount - Units reached so far.
 * @param {number} targetAmount - Units the reached amount is measured against.
 * @returns {number} The missing units.
 */
export function getMissingAmount(reachedAmount, targetAmount) {
  return targetAmount - reachedAmount;
}

/**
 * Returns the missing share of a target amount, used for sorting; it is negative when the target was passed.
 *
 * @param {number} reachedAmount - Units reached so far.
 * @param {number} targetAmount - Units the reached amount is measured against.
 * @returns {number} Missing units divided by the target, or 0 when the target is 0.
 */
export function getMissingShare(reachedAmount, targetAmount) {
  return targetAmount > 0 ? getMissingAmount(reachedAmount, targetAmount) / targetAmount : 0;
}
