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
 * @property {boolean} hasData - Whether a load has ended with data.
 * @property {"loading" | "ready" | "failed"} status - State of the last load.
 * @property {string | null} errorMessage - Why the last load failed.
 * @property {function(): Promise<void>} reload - Loads the list from the server again.
 * @property {function(import("./exportAvailability.js").ExportAvailability, number): Promise<number>} setOfferedAmount - Offers more of the product and reloads; resolves to the new amount offered.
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
