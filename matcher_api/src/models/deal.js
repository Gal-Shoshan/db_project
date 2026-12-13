/**
 * @file The deal entity: an amount of one product that the matcher proposes to move from an export offer to an import order.
 *
 * A proposed deal and an approved deal both hold their amount on the order
 * and on the offer. A rejected or expired deal holds nothing.
 */

import { randomUUID } from "node:crypto";

/**
 * The states of a deal.
 *
 * @type {Readonly<{PROPOSED: "proposed", APPROVED: "approved", REJECTED: "rejected", EXPIRED: "expired"}>}
 */
export const DEAL_STATUSES = Object.freeze({
  PROPOSED: "proposed",
  APPROVED: "approved",
  REJECTED: "rejected",
  EXPIRED: "expired",
});

/**
 * A deal between one import order and one export offer.
 *
 * @typedef {object} Deal
 * @property {string} id - Identifier of the deal.
 * @property {string} productId - Product the deal moves.
 * @property {string} orderId - Import order the deal fills.
 * @property {string} offerId - Export offer the deal takes from.
 * @property {string} importerId - User who placed the order.
 * @property {string} exporterId - User who placed the offer.
 * @property {number} amount - Amount of the product, part or all of the order and of the offer.
 * @property {"proposed" | "approved" | "rejected" | "expired"} status - State of the deal.
 * @property {boolean} importerApproved - Whether the importer has approved.
 * @property {boolean} exporterApproved - Whether the exporter has approved.
 * @property {string | null} rejectedBy - User who rejected the deal, if it was rejected.
 * @property {Date} createdAt - When the matcher proposed the deal.
 * @property {Date} expiresAt - When the deal expires unless both sides have approved.
 * @property {Date | null} resolvedAt - When the deal was approved, rejected or expired.
 */

/**
 * The order, offer, amount and times of a deal to propose.
 *
 * @typedef {object} DealProposal
 * @property {import("./listing.js").Listing} order - Import order the deal fills.
 * @property {import("./listing.js").Listing} offer - Export offer the deal takes from.
 * @property {number} amount - Amount of the product.
 * @property {Date} createdAt - When the deal is proposed.
 * @property {Date} expiresAt - When the deal expires unless both sides have approved.
 */

/**
 * Creates a proposed deal that neither side has approved yet.
 *
 * @param {DealProposal} proposal - The order, offer, amount and times.
 * @returns {Deal} The new deal.
 */
export function createDeal({ order, offer, amount, createdAt, expiresAt }) {
  return {
    id: randomUUID(),
    productId: order.productId,
    orderId: order.id,
    offerId: offer.id,
    importerId: order.userId,
    exporterId: offer.userId,
    amount,
    status: DEAL_STATUSES.PROPOSED,
    importerApproved: false,
    exporterApproved: false,
    rejectedBy: null,
    createdAt,
    expiresAt,
    resolvedAt: null,
  };
}

/**
 * Returns whether the deal ended without both sides approving it.
 *
 * @param {Deal} deal - The deal to check.
 * @returns {boolean} True for a rejected or expired deal.
 */
export function isDeclined(deal) {
  return deal.status === DEAL_STATUSES.REJECTED || deal.status === DEAL_STATUSES.EXPIRED;
}

/**
 * Returns whether the user is the importer or the exporter of the deal.
 *
 * @param {Deal} deal - The deal to check.
 * @param {string} userId - The user.
 * @returns {boolean} True when the user is one of the two sides.
 */
export function isDealParty(deal, userId) {
  return userId === deal.importerId || userId === deal.exporterId;
}

/**
 * Returns the total amount of the deals that have the given status.
 *
 * @param {ReadonlyArray<Deal>} deals - Deals to add up.
 * @param {string} status - One of DEAL_STATUSES.
 * @returns {number} The sum of the amounts.
 */
export function sumAmountsWithStatus(deals, status) {
  return deals
    .filter((deal) => deal.status === status)
    .reduce((total, deal) => total + deal.amount, 0);
}
