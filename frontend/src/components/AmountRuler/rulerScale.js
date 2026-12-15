/**
 * @file Converts between amounts and positions on an amount ruler, on a linear or a logarithmic scale, and picks the ruler's marks.
 *
 * A logarithmic ruler spaces 10, 100, 1,000 and so on evenly, so small and
 * very large amounts can both be reached by dragging. It measures log(1 + x),
 * so a ruler can start at 0.
 */

/** Number of slider positions on a logarithmic ruler. */
export const LOG_POSITIONS = 1000;

const MIN_MARK_GAP = 0.08;
const LINEAR_INNER_MARKS = 3;

/**
 * The amounts a ruler covers and how it spaces them.
 *
 * @typedef {object} RulerRange
 * @property {number} min - Smallest amount, from 0.
 * @property {number} max - Largest amount, at least min.
 * @property {"linear" | "log"} scale - How amounts are spaced along the ruler.
 * @property {string} [belowMinMessage] - Error for a typed amount below min, in place of the general range error.
 */

/**
 * Returns an amount kept within the ruler's range.
 *
 * @param {number} amount - The amount.
 * @param {RulerRange} range - The ruler's range.
 * @returns {number} The amount, no lower than min and no higher than max.
 */
export const clampToRange = (amount, { min, max }) => Math.min(max, Math.max(min, amount));

/**
 * Returns where an amount sits along the ruler, from 0 at min to 1 at max.
 *
 * @param {number} amount - The amount.
 * @param {RulerRange} range - The ruler's range.
 * @returns {number} The fraction of the ruler; 0 when min equals max.
 */
export function toFraction(amount, { min, max, scale }) {
  if (max === min) {
    return 0;
  }
  if (scale === "linear") {
    return (amount - min) / (max - min);
  }
  return (Math.log1p(amount) - Math.log1p(min)) / (Math.log1p(max) - Math.log1p(min));
}

/**
 * Returns the slider position of an amount: the amount itself on a linear ruler, or one of LOG_POSITIONS steps on a logarithmic one.
 *
 * @param {number} amount - The amount.
 * @param {RulerRange} range - The ruler's range.
 * @returns {number} The slider position.
 */
export function toPosition(amount, range) {
  return range.scale === "linear" ? amount : Math.round(toFraction(amount, range) * LOG_POSITIONS);
}

/**
 * Returns the whole amount at a slider position.
 *
 * @param {number} position - The slider position.
 * @param {RulerRange} range - The ruler's range.
 * @returns {number} The amount, within the range.
 */
export function fromPosition(position, range) {
  if (range.scale === "linear") {
    return clampToRange(Math.round(position), range);
  }
  const span = Math.log1p(range.max) - Math.log1p(range.min);
  const amount = Math.expm1(Math.log1p(range.min) + (position / LOG_POSITIONS) * span);
  return clampToRange(Math.round(amount), range);
}

/**
 * Returns the amounts a ruler marks before spacing them out: min, powers of 10 or even steps between, and max.
 *
 * @param {RulerRange} range - The ruler's range.
 * @returns {number[]} The candidate marks, from min to max.
 */
function listCandidateMarks({ min, max, scale }) {
  const inner = [];
  if (scale === "log") {
    for (let power = 10; power < max; power *= 10) {
      if (power > min) inner.push(power);
    }
  } else {
    for (let step = 1; step <= LINEAR_INNER_MARKS; step += 1) {
      inner.push(Math.round(min + ((max - min) * step) / (LINEAR_INNER_MARKS + 1)));
    }
  }
  return [...new Set([min, ...inner, max])];
}

/**
 * Returns the amounts to mark under the ruler, with their places, leaving out marks too close to a neighbor.
 *
 * Min and max are always marked; an inner mark too close to max gives way to it.
 *
 * @param {RulerRange} range - The ruler's range.
 * @returns {{amount: number, fraction: number}[]} The marks, from min to max.
 */
export function getRulerMarks(range) {
  const marks = listCandidateMarks(range).map((amount) => ({ amount, fraction: toFraction(amount, range) }));
  const kept = [marks[0]];
  const maxMark = marks.at(-1);
  marks.slice(1, -1).forEach((mark) => {
    const isFarFromPrevious = mark.fraction - kept.at(-1).fraction >= MIN_MARK_GAP;
    const isFarFromMax = maxMark.fraction - mark.fraction >= MIN_MARK_GAP;
    if (isFarFromPrevious && isFarFromMax) kept.push(mark);
  });
  if (maxMark !== marks[0]) kept.push(maxMark);
  return kept;
}

/**
 * Returns the error shown when a typed amount is not a whole number within the ruler's range.
 *
 * @param {RulerRange} range - The ruler's range.
 * @returns {string} The error message.
 */
export const describeRange = ({ min, max }) =>
  `Enter a whole number from ${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")}.`;

/**
 * Returns the amount in typed digits, or the error when it is empty or outside the ruler's range.
 *
 * @param {string} digits - Typed text with only the digits kept.
 * @param {RulerRange} range - The ruler's range.
 * @returns {{amount: number | null, error: string | null}} The amount and no error, or no amount and the error.
 */
export function parseTypedAmount(digits, range) {
  const amount = Number(digits);
  if (digits !== "" && amount < range.min && range.belowMinMessage) {
    return { amount: null, error: range.belowMinMessage };
  }
  const isInRange = digits !== "" && amount >= range.min && amount <= range.max;
  return isInRange ? { amount, error: null } : { amount: null, error: describeRange(range) };
}
