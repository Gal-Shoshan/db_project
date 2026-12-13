/**
 * @file Filter checkbox for a trend over a chosen number of years, with a menu of the number of years.
 */

import styles from "./TrendFilterChoice.module.css";

/**
 * Returns "year" or "years" to follow a number of years.
 *
 * @param {number} years - The number of years.
 * @returns {string} The unit.
 */
const yearUnit = (years) => (years === 1 ? "year" : "years");

/**
 * Renders the checkbox, the text "over the last", a menu of the number of years and "year" or "years".
 *
 * The menu sits outside the checkbox's label, so picking a number does not
 * toggle the checkbox by itself; the caller decides what a new number does.
 *
 * @param {object} props - Choice props.
 * @param {string} props.label - Name of the trend, for example "Imports on an upward trend".
 * @param {boolean} props.checked - Whether the filter is in use.
 * @param {number} props.years - Chosen number of years.
 * @param {ReadonlyArray<number>} props.yearChoices - Numbers of years the menu offers, in order.
 * @param {function(): void} props.onToggle - Called when the checkbox is pressed.
 * @param {function(number): void} props.onYearsChange - Called with the newly chosen number of years.
 * @returns {JSX.Element} The trend filter.
 */
export default function TrendFilterChoice({ label, checked, years, yearChoices, onToggle, onYearsChange }) {
  return (
    <div className={styles.trendChoice}>
      <label className={styles.trendLabel}>
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          aria-label={`${label} over the last ${years} ${yearUnit(years)}`}
        />
        {label} over the last
      </label>
      <select
        className={styles.yearsSelect}
        value={years}
        aria-label={`Years of ${label.toLowerCase()}`}
        onChange={(event) => onYearsChange(Number(event.target.value))}
      >
        {yearChoices.map((choice) => (
          <option key={choice} value={choice}>
            {choice}
          </option>
        ))}
      </select>
      <span>{yearUnit(years)}</span>
    </div>
  );
}
