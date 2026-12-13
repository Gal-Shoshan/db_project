/**
 * @file Rules over a yearly history of amounts, such as imports or exports: whether last year was above average, and how long the amounts have been rising or falling.
 */

/**
 * Returns whether last year's amount was above the average of the years before it.
 *
 * @param {ReadonlyArray<number>} yearlyAmounts - Amount of each year, oldest first; the last entry is last year.
 * @returns {boolean} True when last year was above that average; false when there is no earlier year.
 */
export function isLastYearAboveAverage(yearlyAmounts) {
  const earlierYears = yearlyAmounts.slice(0, -1);
  if (earlierYears.length === 0) {
    return false;
  }
  const average = earlierYears.reduce((total, amount) => total + amount, 0) / earlierYears.length;
  return yearlyAmounts.at(-1) > average;
}

/**
 * Returns for how many years in a row, ending last year, each year's imports were higher than the year before.
 *
 * @param {ReadonlyArray<number>} yearlyAmounts - Amount of each year, oldest first.
 * @returns {number} The number of rising years; 0 when last year was not higher than the year before.
 */
export function countRisingYears(yearlyAmounts) {
  let years = 0;
  for (let index = yearlyAmounts.length - 1; index > 0 && yearlyAmounts[index] > yearlyAmounts[index - 1]; index -= 1) {
    years += 1;
  }
  return years;
}

/**
 * Returns for how many years in a row, ending last year, each year's imports were lower than the year before.
 *
 * @param {ReadonlyArray<number>} yearlyAmounts - Amount of each year, oldest first.
 * @returns {number} The number of falling years; 0 when last year was not lower than the year before.
 */
export function countFallingYears(yearlyAmounts) {
  return countRisingYears(yearlyAmounts.map((amount) => -amount));
}
