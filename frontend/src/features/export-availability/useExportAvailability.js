/**
 * @file Hook that reads the products the user can export from ExportAvailabilityProvider.
 */

import { useContext } from "react";
import { ExportAvailabilityContext } from "./ExportAvailabilityContext.js";

/**
 * The products the user can export and the action that sets the amount offered of one.
 *
 * @typedef {object} ExportAvailabilityState
 * @property {ReadonlyArray<import("./exportAvailability.js").ExportAvailability>} items - The products.
 * @property {function(string, number): void} setOfferedAmount - Sets the amount offered of the product with the given code.
 */

/**
 * Returns the products the user can export and the setOfferedAmount action.
 *
 * @returns {ExportAvailabilityState} The products.
 * @throws {Error} If called outside ExportAvailabilityProvider.
 */
export function useExportAvailability() {
  const state = useContext(ExportAvailabilityContext);
  if (state === null) {
    throw new Error("useExportAvailability must be used inside ExportAvailabilityProvider.");
  }
  return state;
}
