/**
 * @file Hook that reads the deal proposals from DealProposalsProvider.
 */

import { useContext } from "react";
import { DealProposalsContext } from "./DealProposalsContext.js";

/**
 * The deal proposals of both sides and the action that confirms one.
 *
 * @typedef {object} DealProposalsState
 * @property {ReadonlyArray<import("./dealProposals.js").DealProposal>} dealProposals - The deals of both sides.
 * @property {boolean} hasData - Whether a load has ended with data.
 * @property {"loading" | "ready" | "failed"} status - State of the last load.
 * @property {string | null} errorMessage - Why the last load failed.
 * @property {function(): Promise<void>} reload - Loads the list from the server again.
 * @property {function(import("./dealProposals.js").DealProposal): Promise<void>} confirmDeal - Approves the deal for the user's country and reloads.
 * @property {function(import("./dealProposals.js").DealProposal): Promise<void>} rejectDeal - Rejects and deletes the deal for both sides and reloads.
 */

/**
 * Returns the deal proposals and the confirmDeal and rejectDeal actions.
 *
 * @returns {DealProposalsState} The deal proposals.
 * @throws {Error} If called outside DealProposalsProvider.
 */
export function useDealProposals() {
  const state = useContext(DealProposalsContext);
  if (state === null) {
    throw new Error("useDealProposals must be used inside DealProposalsProvider.");
  }
  return state;
}
