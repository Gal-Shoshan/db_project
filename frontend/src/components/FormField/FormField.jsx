/**
 * @file Labeled input or drop-down list with an optional hint and error message, for forms; a password input gets a show/hide button.
 */

import { useId, useState } from "react";
import styles from "./FormField.module.css";

/**
 * Renders the eye icon of the show/hide button: an open eye while the password is hidden, a crossed-out eye while it shows.
 *
 * @param {object} props - Icon props.
 * @param {boolean} props.isVisible - Whether the password shows.
 * @returns {JSX.Element} The icon, hidden from screen readers.
 */
function EyeIcon({ isVisible }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-icon={isVisible ? "eye-off" : "eye"}
    >
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {isVisible && <path d="M3 3l18 18" />}
    </svg>
  );
}

/**
 * Renders a password input with a button inside its box that shows or hides the typed text.
 *
 * The password starts hidden, and each input has its own button. The
 * button is not a submit button, so it never sends the form.
 *
 * @param {object} props - Input props; any other prop is passed to the native input.
 * @param {string} props.id - Element id of the input.
 * @returns {JSX.Element} The input and its button.
 */
function PasswordInput({ id, ...inputProps }) {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <div className={styles.passwordBox}>
      <input id={id} {...inputProps} type={isVisible ? "text" : "password"} />
      <button
        type="button"
        className={styles.toggle}
        aria-label={isVisible ? "Hide password" : "Show password"}
        aria-controls={id}
        onClick={() => setIsVisible((wasVisible) => !wasVisible)}
      >
        <EyeIcon isVisible={isVisible} />
      </button>
    </div>
  );
}

/**
 * Renders a label and an input, or a drop-down list when options are given, and links the hint and error text to it for screen readers.
 *
 * A password input gets a button inside its box that shows or hides the text.
 * @param {object} props - Field props; any other prop is passed to the native input or select.
 * @param {string} props.label - Visible label text.
 * @param {string} props.name - Input name, also the key of the field's value in the form state.
 * @param {string} [props.hint] - Help text shown under the input.
 * @param {string} [props.error] - Error message shown under the input; marks the input invalid.
 * @param {ReadonlyArray<{value: string, label: string}>} [props.options] - Choices of a drop-down list, after an empty "Choose…" choice.
 * @returns {JSX.Element} The form field.
 */
export default function FormField({ label, name, hint, error, options, ...inputProps }) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={styles.field}>
      <label htmlFor={inputId} className={styles.label}>
        {label}
      </label>
      {options ? (
        <select
          id={inputId}
          name={name}
          className={styles.input}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...inputProps}
        >
          <option value="">Choose…</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : inputProps.type === "password" ? (
        <PasswordInput
          id={inputId}
          name={name}
          className={`${styles.input} ${styles.passwordInput}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...inputProps}
        />
      ) : (
        <input
          id={inputId}
          name={name}
          className={styles.input}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...inputProps}
        />
      )}
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
