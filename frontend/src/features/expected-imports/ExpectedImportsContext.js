/**
 * @file React context that carries the expected imports and the action that sets the amount ordered of one.
 */

import { createContext } from "react";

/**
 * Context value: the expected imports and their action, or null outside ExpectedImportsProvider.
 *
 * @type {import("react").Context<import("./useExpectedImports.js").ExpectedImportsState | null>}
 */
export const ExpectedImportsContext = createContext(null);
