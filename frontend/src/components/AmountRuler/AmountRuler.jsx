/**
 * @file Ruler for picking a whole number of units: an amount field above a slider with marks under it, kept in step with each other.
 */

import { useId, useState } from "react";
import { formatCompactCount, formatCount } from "@/utils/formatters.js";
import {
  LOG_POSITIONS,
  clampToRange,
  fromPosition,
  getRulerMarks,
  parseTypedAmount,
  toPosition,
} from "./rulerScale.js";
import styles from "./AmountRuler.module.css";

const STEP_KEYS = Object.freeze({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 });
const NON_DIGITS = /\D/g;

/**
 * Renders the chosen amount as a field the user can type in, with an error under the ruler's header while the text is not in range.
 *
 * While the field has focus it shows plain digits, and any other character
 * is dropped as it is typed. Each amount in range moves the ruler at once.
 * When the field loses focus, an amount outside the range is moved to the
 * nearest end of the range, and an empty field goes back to the chosen amount.
 *
 * @param {object} props - Field props.
 * @param {string} props.id - Element id of the field, which the label names.
 * @param {string} props.errorId - Element id of the error message.
 * @param {number} props.value - Chosen amount.
 * @param {import("./rulerScale.js").RulerRange} props.range - Smallest and largest amount.
 * @param {function(number): void} props.onChange - Called with each typed amount in range.
 * @param {function(boolean): void} props.onValidityChange - Called with whether the typed text is an amount in range.
 * @returns {JSX.Element} The field and its error.
 */
function TypedAmount({ id, errorId, value, range, onChange, onValidityChange }) {
  const [draft, setDraft] = useState(null);
  const error = draft === null ? null : parseTypedAmount(draft, range).error;

  /**
   * Keeps the typed digits and moves the ruler when they make an amount in range.
   *
   * @param {import("react").ChangeEvent<HTMLInputElement>} event - The change of the field.
   */
  const handleChange = (event) => {
    const digits = event.target.value.replace(NON_DIGITS, "");
    const result = parseTypedAmount(digits, range);
    setDraft(digits);
    onValidityChange(result.error === null);
    if (result.amount !== null) {
      onChange(result.amount);
    }
  };

  /**
   * Stops editing: moves an amount outside the range to its nearest end, or drops an empty field.
   */
  const finishEditing = () => {
    if (draft !== null && draft !== "") {
      onChange(clampToRange(Number(draft), range));
    }
    setDraft(null);
    onValidityChange(true);
  };

  /**
   * Keeps Enter from submitting the form while the typed text is not in range.
   *
   * @param {import("react").KeyboardEvent<HTMLInputElement>} event - The key press.
   */
  const blockInvalidSubmit = (event) => {
    if (event.key === "Enter" && error !== null) {
      event.preventDefault();
    }
  };

  return (
    <>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className={styles.value}
        value={draft ?? formatCount(value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onFocus={() => setDraft(String(value))}
        onChange={handleChange}
        onBlur={finishEditing}
        onKeyDown={blockInvalidSubmit}
      />
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </>
  );
}

/**
 * Renders the label and the amount field, the slider, the marks under it and a hint.
 *
 * Typing an amount in range moves the slider, and moving the slider updates
 * the field. Dragging follows the ruler's scale. The arrow keys always change the amount
 * by 1 unit, so any whole amount in the range can be reached; Page Up, Page
 * Down, Home and End move along the ruler as usual.
 *
 * @param {object} props - Ruler props.
 * @param {string} props.label - Name of the amount, for example "Amount ordered".
 * @param {number} props.value - Chosen amount.
 * @param {import("./rulerScale.js").RulerRange} props.range - Smallest and largest amount, and the scale.
 * @param {string} props.hint - Text under the ruler, for example why the range starts where it does.
 * @param {function(number): void} props.onChange - Called with the newly chosen amount.
 * @param {function(boolean): void} props.onValidityChange - Called with whether the typed text is an amount in range.
 * @returns {JSX.Element} The ruler.
 */
export default function AmountRuler({ label, value, range, hint, onChange, onValidityChange }) {
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const fieldId = `${baseId}-field`;
  const hintId = `${baseId}-hint`;
  const isLinear = range.scale === "linear";

  /**
   * Changes the amount by 1 unit for an arrow key, instead of moving one slider step.
   *
   * @param {import("react").KeyboardEvent<HTMLInputElement>} event - The key press.
   */
  const stepByUnit = (event) => {
    const step = STEP_KEYS[event.key];
    if (step === undefined) {
      return;
    }
    event.preventDefault();
    onChange(clampToRange(value + step, range));
  };

  return (
    <div className={styles.ruler}>
      <div className={styles.header}>
        <label id={labelId} htmlFor={fieldId} className={styles.label}>
          {label}
        </label>
        <TypedAmount
          id={fieldId}
          errorId={`${baseId}-error`}
          value={value}
          range={range}
          onChange={onChange}
          onValidityChange={onValidityChange}
        />
      </div>
      <input
        type="range"
        aria-labelledby={labelId}
        className={styles.slider}
        min={isLinear ? range.min : 0}
        max={isLinear ? range.max : LOG_POSITIONS}
        step={1}
        value={toPosition(value, range)}
        aria-valuetext={formatCount(value)}
        aria-describedby={hintId}
        onKeyDown={stepByUnit}
        onChange={(event) => onChange(fromPosition(Number(event.target.value), range))}
      />
      <div className={styles.marks} aria-hidden="true">
        {getRulerMarks(range).map((mark) => (
          <span key={mark.amount} className={styles.mark} style={{ left: `${mark.fraction * 100}%` }}>
            {formatCompactCount(mark.amount)}
          </span>
        ))}
      </div>
      <p id={hintId} className={styles.hint}>
        {hint}
      </p>
    </div>
  );
}
