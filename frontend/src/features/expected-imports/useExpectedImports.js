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
 * @property {boolean} hasData - Whether a load has ended with data.
 * @property {"loading" | "ready" | "failed"} status - State of the last load.
 * @property {string | null} errorMessage - Why the last load failed.
 * @property {function(): Promise<void>} reload - Loads the list from the server again.
 * @property {function(import("./expectedImports.js").ExpectedImport, number): Promise<number>} setOrderedAmount - Orders more of the product and reloads; resolves to the new amount ordered.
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
