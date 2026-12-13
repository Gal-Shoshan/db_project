/**
 * @file React context that carries the products the user can export and the action that sets the amount offered of one.
 */

import { createContext } from "react";

/**
 * Context value: the products and their action, or null outside ExportAvailabilityProvider.
 *
 * @type {import("react").Context<import("./useExportAvailability.js").ExportAvailabilityState | null>}
 */
export const ExportAvailabilityContext = createContext(null);
