/**
 * @file Labeled text box with a scrolling list under it of the options whose name starts with the typed text.
 */

import { useEffect, useId, useRef, useState } from "react";
import styles from "./ComboBox.module.css";
import { filterOptionsByPrefix } from "./filterOptionsByPrefix.js";

/**
 * Renders a text box whose list shows the options that start with the typed text, for the user to pick one.
 *
 * The list opens when the box gets focus or the user types, and closes when
 * an option is picked, Escape is pressed or the focus leaves. Up and Down
 * move through the list and Enter picks the highlighted option. Picking an
 * option puts its label in the box. The box itself keeps any typed text, so
 * the form decides whether the text names an option.
 *
 * @param {object} props - Field props.
 * @param {string} props.label - Visible label text.
 * @param {string} props.name - Input name.
 * @param {ReadonlyArray<string>} props.options - Labels of the options, in display order.
 * @param {string} props.value - Text in the box.
 * @param {function(string): void} props.onValueChange - Called with the new text when the user types or picks an option.
 * @param {string} props.emptyMessage - Shown in the list when no option matches.
 * @param {string} [props.hint] - Help text shown under the box.
 * @param {string} [props.error] - Error message shown under the box; marks the box invalid.
 * @returns {JSX.Element} The combo box.
 */
export default function ComboBox({ label, name, options, value, onValueChange, emptyMessage, hint, error }) {
  const inputId = useId();
  const listId = `${inputId}-list`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listRef = useRef(null);
  const shownOptions = filterOptionsByPrefix(options, value);
  /**
   * Returns the element id of a shown option.
   *
   * @param {number} index - Position of the option in the shown list.
   * @returns {string} The id.
   */
  const optionId = (index) => `${inputId}-option-${index}`;
  const activeOptionId = isOpen && activeIndex >= 0 ? optionId(activeIndex) : undefined;

  useEffect(() => {
    if (activeOptionId !== undefined) {
      listRef.current?.querySelector(`[id="${activeOptionId}"]`)?.scrollIntoView?.({ block: "nearest" });
    }
  }, [activeOptionId]);

  /**
   * Puts the picked option in the box and closes the list.
   *
   * @param {string} option - Label of the picked option.
   */
  const pick = (option) => {
    onValueChange(option);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  /**
   * Stores the typed text and opens the list with nothing highlighted.
   *
   * @param {import("react").ChangeEvent<HTMLInputElement>} event - Change event of the box.
   */
  const handleChange = (event) => {
    onValueChange(event.target.value);
    setIsOpen(true);
    setActiveIndex(-1);
  };

  /**
   * Moves the highlight with Up and Down, picks with Enter and closes with Escape.
   *
   * @param {import("react").KeyboardEvent<HTMLInputElement>} event - Key event of the box.
   */
  const handleKeyDown = (event) => {
    const lastIndex = shownOptions.length - 1;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setIsOpen(true);
      setActiveIndex((index) => Math.min(lastIndex, Math.max(0, index + step)));
    } else if (event.key === "Enter" && isOpen && activeIndex >= 0 && activeIndex <= lastIndex) {
      event.preventDefault();
      pick(shownOptions[activeIndex]);
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setIsOpen(false);
    }
  };

  return (
    <div className={styles.field}>
      <label htmlFor={inputId} className={styles.label}>
        {label}
      </label>
      <div className={styles.control}>
        <input
          id={inputId}
          name={name}
          type="text"
          role="combobox"
          autoComplete="off"
          className={styles.input}
          value={value}
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-activedescendant={activeOptionId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setIsOpen(false)}
        />
        <div className={styles.popup} hidden={!isOpen}>
          <ul id={listId} ref={listRef} role="listbox" aria-label={label} className={styles.list}>
            {shownOptions.map((option, index) => (
              <li
                key={option}
                id={optionId(index)}
                role="option"
                aria-selected={index === activeIndex}
                className={styles.option}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(option)}
              >
                {option}
              </li>
            ))}
          </ul>
          {shownOptions.length === 0 && <p className={styles.empty}>{emptyMessage}</p>}
        </div>
      </div>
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
