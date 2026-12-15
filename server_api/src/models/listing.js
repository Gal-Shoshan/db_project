/**
 * @file The listing entity: an import order or an export offer of one product, and how much of it deals hold.
 *
 * Orders and offers follow the same rules, so both are listings that differ
 * only in their kind.
 */

import { DEAL_STATUSES, sumAmountsWithStatus } from "./deal.js";

/**
 * The two kinds of listing.
 *
 * @type {Readonly<{ORDER: "order", OFFER: "offer"}>}
 */
export const LISTING_KINDS = Object.freeze({ ORDER: "order", OFFER: "offer" });

/**
 * The states of a listing.
 *
 * @type {Readonly<{OPEN: "open", FILLED: "filled", CANCELLED: "cancelled"}>}
 */
export const LISTING_STATUSES = Object.freeze({
  OPEN: "open",
  FILLED: "filled",
  CANCELLED: "cancelled",
});

/**
 * An import order or an export offer.
 *
 * @typedef {object} Listing
 * @property {string} id - Identifier of the listing.
 * @property {"order" | "offer"} kind - Whether the user wants to import or to export.
 * @property {string} userId - User who placed the listing.
 * @property {string} productId - Product to import or export.
 * @property {number} amount - Amount ordered or offered; lowering the country's total can reduce it, never below its approved amount.
 * @property {number} queuePosition - Place in the product's queue; a lower number is matched first.
 * @property {Date} createdAt - When the listing was placed.
 * @property {Date | null} cancelledAt - When the user cancelled the listing, if they did.
 */

/**
 * What a user sends to place a listing, with its id and its place in the queue.
 *
 * @typedef {object} ListingDraft
 * @property {string} id - Identifier the database gave the listing.
 * @property {"order" | "offer"} kind - Whether the user wants to import or to export.
 * @property {string} userId - User who places the listing.
 * @property {string} productId - Product to import or export.
 * @property {number} amount - Amount ordered or offered.
 * @property {number} queuePosition - Place in the product's queue.
 * @property {Date} createdAt - When the listing is placed.
 */

/**
 * A listing as callers see it, with the amounts its deals hold.
 *
 * @typedef {object} ListingSummary
 * @property {string} id - Identifier of the listing.
 * @property {string} userId - User who placed the listing.
 * @property {string} productId - Product to import or export.
 * @property {number} amount - Amount ordered or offered.
 * @property {number} proposedAmount - Amount in deals that wait for approval.
 * @property {number} approvedAmount - Amount in deals that both sides approved.
 * @property {number} unmatchedAmount - Amount that no deal holds.
 * @property {"open" | "filled" | "cancelled"} status - State of the listing.
 * @property {Date} createdAt - When the listing was placed.
 * @property {Date | null} cancelledAt - When the user cancelled the listing, if they did.
 */

/**
 * Creates an open listing.
 *
 * @param {ListingDraft} draft - The listing's id, kind, owner, product, amount and place in the queue.
 * @returns {Listing} The new listing.
 */
export function createListing({ id, kind, userId, productId, amount, queuePosition, createdAt }) {
  return { id, kind, userId, productId, amount, queuePosition, createdAt, cancelledAt: null };
}

/**
 * Returns the state of a listing.
 *
 * @param {Listing} listing - The listing.
 * @param {number} approvedAmount - Amount of the listing in approved deals.
 * @returns {"open" | "filled" | "cancelled"} Cancelled, filled when approved deals cover the whole amount, otherwise open.
 */
function statusOf(listing, approvedAmount) {
  if (listing.cancelledAt !== null) {
    return LISTING_STATUSES.CANCELLED;
  }
  return approvedAmount === listing.amount ? LISTING_STATUSES.FILLED : LISTING_STATUSES.OPEN;
}

/**
 * Describes a listing for a caller, with the amounts its deals hold.
 *
 * @param {Listing} listing - The listing.
 * @param {ReadonlyArray<import("./deal.js").Deal>} deals - Every deal of the listing, in any state.
 * @returns {ListingSummary} The listing with its proposed, approved and unmatched amounts.
 */
export function summarizeListing(listing, deals) {
  const proposedAmount = sumAmountsWithStatus(deals, DEAL_STATUSES.PROPOSED);
  const approvedAmount = sumAmountsWithStatus(deals, DEAL_STATUSES.APPROVED);
  return {
    id: listing.id,
    userId: listing.userId,
    productId: listing.productId,
    amount: listing.amount,
    proposedAmount,
    approvedAmount,
    unmatchedAmount: listing.amount - proposedAmount - approvedAmount,
    status: statusOf(listing, approvedAmount),
    createdAt: listing.createdAt,
    cancelledAt: listing.cancelledAt,
  };
}

/**
 * Returns how much of a listing the matcher may still put into new deals.
 *
 * @param {Listing} listing - The listing.
 * @param {ReadonlyArray<import("./deal.js").Deal>} deals - Every deal of the listing, in any state.
 * @returns {number} The unmatched amount, or 0 for a cancelled listing.
 */
export function matchableAmount(listing, deals) {
  const summary = summarizeListing(listing, deals);
  return summary.status === LISTING_STATUSES.CANCELLED ? 0 : summary.unmatchedAmount;
}
