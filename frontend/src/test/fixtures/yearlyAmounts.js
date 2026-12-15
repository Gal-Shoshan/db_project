/**
 * @file Builds yearly histories of amounts for test fixtures, with a rising, falling or no trend of a chosen length ending last year.
 */

import { randomInteger } from "./seededRandom.js";

/** Number of past years in each fixture history, enough for a 10-year trend. */
export const HISTORY_YEARS = 11;

const LAST_YEAR_MIN_SHARE = 0.8;
const LAST_YEAR_MAX_SHARE = 1.2;
const MIN_YEARLY_CHANGE_SHARE = 0.03;
const MAX_YEARLY_CHANGE_SHARE = 0.08;
const OLDER_YEAR_MIN_SHARE = 0.7;
const OLDER_YEAR_MAX_SHARE = 1.1;

/**
 * Returns a random whole number between two shares of a base amount, at least 1.
 *
 * @param {function(): number} random - Random number generator.
 * @param {number} base - The base amount.
 * @param {number} minShare - Smallest share of the base.
 * @param {number} maxShare - Largest share of the base.
 * @returns {number} The amount.
 */
const randomShareOf = (random, base, minShare, maxShare) =>
  Math.max(1, randomInteger(random, Math.round(base * minShare), Math.round(base * maxShare)));

/**
 * Builds a yearly history of amounts, oldest first, whose trend ending last year has exactly the given direction and length.
 *
 * Going back from last year, each trend year changes by a few percent. The
 * year just before the trend breaks it, and older years vary around the base.
 * A history without a trend repeats last year's amount the year before.
 *
 * @param {function(): number} random - Random number generator.
 * @param {number} base - Typical yearly amount.
 * @param {"up" | "down" | "none"} direction - Direction of the trend.
 * @param {number} trendYears - Length of the trend in years, from 0 to HISTORY_YEARS - 1.
 * @returns {number[]} The yearly amounts.
 */
export function buildYearlyAmounts(random, base, direction, trendYears) {
  const stepTowardThePast = direction === "up" ? -1 : 1;
  const lastYear = randomShareOf(random, base, LAST_YEAR_MIN_SHARE, LAST_YEAR_MAX_SHARE);
  const history = [lastYear];
  for (let year = 0; year < trendYears; year += 1) {
    const change = randomShareOf(random, base, MIN_YEARLY_CHANGE_SHARE, MAX_YEARLY_CHANGE_SHARE);
    history.unshift(history[0] + stepTowardThePast * change);
  }
  if (history.length < HISTORY_YEARS) {
    const breakChange =
      direction === "none" ? 0 : randomShareOf(random, base, MIN_YEARLY_CHANGE_SHARE, MAX_YEARLY_CHANGE_SHARE);
    history.unshift(history[0] - stepTowardThePast * breakChange);
  }
  while (history.length < HISTORY_YEARS) {
    history.unshift(randomShareOf(random, base, OLDER_YEAR_MIN_SHARE, OLDER_YEAR_MAX_SHARE));
  }
  return history;
}
