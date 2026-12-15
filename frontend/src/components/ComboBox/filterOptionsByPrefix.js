/**
 * @file Narrows a combo box's options to those that start with the typed text.
 */

/**
 * Returns the options whose label starts with the typed text, ignoring upper and lower case.
 *
 * @param {ReadonlyArray<string>} options - Every option, in display order.
 * @param {string} text - The typed text; spaces before it are ignored.
 * @returns {string[]} The matching options, in display order; every option for empty text.
 */
export function filterOptionsByPrefix(options, text) {
  const prefix = text.trimStart().toLocaleLowerCase();
  return options.filter((option) => option.toLocaleLowerCase().startsWith(prefix));
}
