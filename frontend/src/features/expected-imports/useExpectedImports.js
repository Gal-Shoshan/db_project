/**
 * @file Hook that reads the expected imports from ExpectedImportsProvider.
 */

import { useContext } from "react";
import { ExpectedImportsContext } from "./ExpectedImportsContext.js";

/**
 * The expected imports and the action that sets the amount ordered of one.
 *
 * @typedef {object} ExpectedImportsState
 * @property {ReadonlyArray<import("./expectedImports.js").ExpectedImport>} expectedImports - The expected imports.
 * @property {function(string, number): void} setOrderedAmount - Sets the amount ordered of the expected import with the given code.
 */

/**
 * Returns the expected imports and the setOrderedAmount action.
 *
 * @returns {ExpectedImportsState} The expected imports.
 * @throws {Error} If called outside ExpectedImportsProvider.
 */
export function useExpectedImports() {
  const state = useContext(ExpectedImportsContext);
  if (state === null) {
    throw new Error("useExpectedImports must be used inside ExpectedImportsProvider.");
  }
  return state;
}
