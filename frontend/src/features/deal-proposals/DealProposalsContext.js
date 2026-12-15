/**
 * @file React context that carries the deal proposals and the action that confirms one.
 */

import { createContext } from "react";

/**
 * Context value: the deal proposals and their action, or null outside DealProposalsProvider.
 *
 * @type {import("react").Context<import("./useDealProposals.js").DealProposalsState | null>}
 */
export const DealProposalsContext = createContext(null);
