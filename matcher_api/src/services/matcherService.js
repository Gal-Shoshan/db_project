/**
 * @file The matcher's use cases: placing and cancelling orders and offers, proposing deals, and approving, rejecting and expiring them.
 *
 * A proposed deal and an approved deal both hold their amount, so an order or
 * offer is never matched beyond its amount. Rejecting or expiring a deal frees
 * the amount, and the matcher looks for other partners right away.
 */

import { ERROR_CODES, MatcherError } from "../errors.js";
import { DEAL_STATUSES, createDeal, isDealParty, isDeclined } from "../models/deal.js";
import {
  LISTING_KINDS,
  LISTING_STATUSES,
  createListing,
  matchableAmount,
  summarizeListing,
} from "../models/listing.js";
import { planDeals } from "./planDeals.js";

/**
 * What the service needs to run.
 *
 * @typedef {object} MatcherServiceOptions
 * @property {import("../repositories/tradeStore.js").TradeStore} store - Where listings and deals are kept.
 * @property {() => Date} now - Returns the current time.
 * @property {number} dealApprovalTimeoutMs - How long both sides have to approve a proposed deal, in milliseconds.
 */

/**
 * What a user sends to place an order or an offer.
 *
 * @typedef {object} ListingRequest
 * @property {string} userId - User who places it.
 * @property {string} productId - Product to import or export.
 * @property {number} amount - Whole amount ordered or offered, at least 1.
 */

/**
 * Fields the listed orders or offers must match; an undefined field matches all.
 *
 * @typedef {object} ListingFilter
 * @property {string} [userId] - User who placed the listing.
 * @property {string} [productId] - Product of the listing.
 * @property {string} [status] - State of the listing.
 */

/**
 * Returns the key that names one order and offer pair.
 *
 * @param {string} orderId - Identifier of the order.
 * @param {string} offerId - Identifier of the offer.
 * @returns {string} The key of the pair.
 */
function pairKey(orderId, offerId) {
  return `${orderId}:${offerId}`;
}

/**
 * Returns a copy of a deal that callers may keep and change.
 *
 * @param {import("../models/deal.js").Deal} deal - The stored deal.
 * @returns {import("../models/deal.js").Deal} The copy.
 */
function copyDeal(deal) {
  return { ...deal };
}

/**
 * Matches import orders with export offers and tracks the deals between them.
 */
export class MatcherService {
  #store;
  #now;
  #dealApprovalTimeoutMs;

  /**
   * Creates the service.
   *
   * @param {MatcherServiceOptions} options - The store, the clock and the approval timeout.
   */
  constructor({ store, now, dealApprovalTimeoutMs }) {
    this.#store = store;
    this.#now = now;
    this.#dealApprovalTimeoutMs = dealApprovalTimeoutMs;
  }

  /**
   * Places an order or an offer at the end of its product's queue and proposes the deals it makes possible.
   *
   * @param {"order" | "offer"} kind - Whether the user wants to import or to export.
   * @param {ListingRequest} request - The user, product and amount.
   * @returns {import("../models/listing.js").ListingSummary} The new listing with the amounts already in deals.
   */
  placeListing(kind, { userId, productId, amount }) {
    const listing = createListing({
      kind,
      userId,
      productId,
      amount,
      queuePosition: this.#store.takeNextQueuePosition(),
      createdAt: this.#now(),
    });
    this.#store.saveListing(listing);
    this.#proposeDeals(productId);
    return this.#summarize(listing);
  }

  /**
   * Returns one order or offer.
   *
   * @param {"order" | "offer"} kind - Kind of the listing.
   * @param {string} listingId - Identifier of the listing.
   * @returns {import("../models/listing.js").ListingSummary} The listing with its amounts.
   * @throws {MatcherError} If no listing of this kind has the id.
   */
  getListing(kind, listingId) {
    return this.#summarize(this.#requireListing(kind, listingId));
  }

  /**
   * Lists the orders or the offers, oldest first.
   *
   * @param {"order" | "offer"} kind - Kind of the listings.
   * @param {ListingFilter} [filter={}] - Fields the listings must match.
   * @returns {Array<import("../models/listing.js").ListingSummary>} The matching listings with their amounts.
   */
  listListings(kind, { userId, productId, status } = {}) {
    return this.#store
      .listListings({ kind, userId, productId })
      .map((listing) => this.#summarize(listing))
      .filter((summary) => status === undefined || summary.status === status);
  }

  /**
   * Cancels an open order or offer: its unmatched amount is withdrawn and its proposed deals are rejected.
   *
   * Approved deals stay. The partners of the rejected deals get their amounts
   * back and are matched again.
   *
   * @param {"order" | "offer"} kind - Kind of the listing.
   * @param {string} listingId - Identifier of the listing.
   * @returns {import("../models/listing.js").ListingSummary} The cancelled listing.
   * @throws {MatcherError} If the listing does not exist, or is already filled or cancelled.
   */
  cancelListing(kind, listingId) {
    const listing = this.#requireListing(kind, listingId);
    const { status } = this.#summarize(listing);
    if (status !== LISTING_STATUSES.OPEN) {
      throw new MatcherError(
        ERROR_CODES.LISTING_NOT_OPEN,
        `The ${kind} ${listingId} is ${status}; only an open ${kind} can be cancelled.`,
      );
    }
    listing.cancelledAt = this.#now();
    this.#store
      .listDealsOfListing(listingId)
      .filter((deal) => deal.status === DEAL_STATUSES.PROPOSED)
      .forEach((deal) => this.#reject(deal, listing.userId));
    this.#proposeDeals(listing.productId);
    return this.#summarize(listing);
  }

  /**
   * Returns one deal.
   *
   * @param {string} dealId - Identifier of the deal.
   * @returns {import("../models/deal.js").Deal} The deal.
   * @throws {MatcherError} If no deal has the id.
   */
  getDeal(dealId) {
    return copyDeal(this.#requireDeal(dealId));
  }

  /**
   * Lists the deals, oldest first.
   *
   * @param {import("../repositories/tradeStore.js").DealQuery} [filter={}] - Fields the deals must match.
   * @returns {Array<import("../models/deal.js").Deal>} The matching deals.
   */
  listDeals(filter = {}) {
    return this.#store.listDeals(filter).map(copyDeal);
  }

  /**
   * Records that one side approves a proposed deal; the deal is approved once both sides have.
   *
   * @param {string} dealId - Identifier of the deal.
   * @param {string} userId - The importer or the exporter of the deal.
   * @returns {import("../models/deal.js").Deal} The deal after the approval.
   * @throws {MatcherError} If the deal does not exist, the user is not one of its sides, or it is no longer proposed.
   */
  approveDeal(dealId, userId) {
    const deal = this.#requireProposedDeal(dealId, userId);
    if (userId === deal.importerId) {
      deal.importerApproved = true;
    } else {
      deal.exporterApproved = true;
    }
    if (deal.importerApproved && deal.exporterApproved) {
      deal.status = DEAL_STATUSES.APPROVED;
      deal.resolvedAt = this.#now();
    }
    return copyDeal(deal);
  }

  /**
   * Rejects a proposed deal for one side, frees its amount on both sides and matches them again.
   *
   * The same order and offer are not proposed to each other again.
   *
   * @param {string} dealId - Identifier of the deal.
   * @param {string} userId - The importer or the exporter of the deal.
   * @returns {import("../models/deal.js").Deal} The rejected deal.
   * @throws {MatcherError} If the deal does not exist, the user is not one of its sides, or it is no longer proposed.
   */
  rejectDeal(dealId, userId) {
    const deal = this.#requireProposedDeal(dealId, userId);
    this.#reject(deal, userId);
    this.#proposeDeals(deal.productId);
    return copyDeal(deal);
  }

  /**
   * Expires every proposed deal whose approval time has passed, and matches the freed amounts again.
   *
   * @returns {number} How many deals expired.
   */
  expireOverdueDeals() {
    const overdueDeals = this.#store
      .listDeals({ status: DEAL_STATUSES.PROPOSED })
      .filter((deal) => this.#isOverdue(deal));
    this.#expire(overdueDeals);
    return overdueDeals.length;
  }

  /**
   * Returns a listing as callers see it.
   *
   * @param {import("../models/listing.js").Listing} listing - The stored listing.
   * @returns {import("../models/listing.js").ListingSummary} The listing with its amounts.
   */
  #summarize(listing) {
    return summarizeListing(listing, this.#store.listDealsOfListing(listing.id));
  }

  /**
   * Returns the stored listing of the given kind and id.
   *
   * @param {"order" | "offer"} kind - Kind of the listing.
   * @param {string} listingId - Identifier of the listing.
   * @returns {import("../models/listing.js").Listing} The listing.
   * @throws {MatcherError} If no listing of this kind has the id.
   */
  #requireListing(kind, listingId) {
    const listing = this.#store.findListing(listingId);
    if (listing === undefined || listing.kind !== kind) {
      throw new MatcherError(ERROR_CODES.NOT_FOUND, `There is no ${kind} with the id ${listingId}.`);
    }
    return listing;
  }

  /**
   * Returns the stored deal with the given id.
   *
   * @param {string} dealId - Identifier of the deal.
   * @returns {import("../models/deal.js").Deal} The deal.
   * @throws {MatcherError} If no deal has the id.
   */
  #requireDeal(dealId) {
    const deal = this.#store.findDeal(dealId);
    if (deal === undefined) {
      throw new MatcherError(ERROR_CODES.NOT_FOUND, `There is no deal with the id ${dealId}.`);
    }
    return deal;
  }

  /**
   * Returns a stored deal that the user may still approve or reject.
   *
   * A deal whose approval time has passed expires here, so a late answer is
   * refused even before the next expiry check.
   *
   * @param {string} dealId - Identifier of the deal.
   * @param {string} userId - User who answers the deal.
   * @returns {import("../models/deal.js").Deal} The proposed deal.
   * @throws {MatcherError} If the deal does not exist, the user is not one of its sides, or it is no longer proposed.
   */
  #requireProposedDeal(dealId, userId) {
    const deal = this.#requireDeal(dealId);
    if (!isDealParty(deal, userId)) {
      throw new MatcherError(
        ERROR_CODES.NOT_A_DEAL_PARTY,
        `The user ${userId} is neither the importer nor the exporter of the deal ${dealId}.`,
      );
    }
    if (deal.status === DEAL_STATUSES.PROPOSED && this.#isOverdue(deal)) {
      this.#expire([deal]);
    }
    if (deal.status !== DEAL_STATUSES.PROPOSED) {
      throw new MatcherError(
        ERROR_CODES.DEAL_NOT_PROPOSED,
        `The deal ${dealId} is ${deal.status}; only a proposed deal can be approved or rejected.`,
      );
    }
    return deal;
  }

  /**
   * Returns whether the approval time of a deal has passed.
   *
   * @param {import("../models/deal.js").Deal} deal - The deal to check.
   * @returns {boolean} True when the deal's expiry time is now or earlier.
   */
  #isOverdue(deal) {
    return deal.expiresAt.getTime() <= this.#now().getTime();
  }

  /**
   * Marks a proposed deal as rejected, which frees its amount on both sides.
   *
   * @param {import("../models/deal.js").Deal} deal - The proposed deal.
   * @param {string} userId - User who rejects it.
   * @returns {void}
   */
  #reject(deal, userId) {
    deal.status = DEAL_STATUSES.REJECTED;
    deal.rejectedBy = userId;
    deal.resolvedAt = this.#now();
  }

  /**
   * Marks proposed deals as expired, then matches the freed amounts again.
   *
   * A side that did not answer in time moves to the end of its queue, so a
   * user who never answers cannot keep holding the amounts of new partners.
   * A side that approved keeps its place.
   *
   * @param {ReadonlyArray<import("../models/deal.js").Deal>} deals - Proposed deals whose approval time has passed.
   * @returns {void}
   */
  #expire(deals) {
    for (const deal of deals) {
      deal.status = DEAL_STATUSES.EXPIRED;
      deal.resolvedAt = this.#now();
      this.#requeueSidesWithoutAnswer(deal);
    }
    new Set(deals.map((deal) => deal.productId)).forEach((productId) => this.#proposeDeals(productId));
  }

  /**
   * Moves the order and the offer of an expired deal to the end of the queue, unless their user approved.
   *
   * @param {import("../models/deal.js").Deal} deal - The expired deal.
   * @returns {void}
   */
  #requeueSidesWithoutAnswer(deal) {
    if (!deal.importerApproved) {
      this.#store.findListing(deal.orderId).queuePosition = this.#store.takeNextQueuePosition();
    }
    if (!deal.exporterApproved) {
      this.#store.findListing(deal.offerId).queuePosition = this.#store.takeNextQueuePosition();
    }
  }

  /**
   * Returns the listings of one kind that still wait for a partner, first in the queue first.
   *
   * @param {"order" | "offer"} kind - Kind of the listings.
   * @param {string} productId - Product of the listings.
   * @returns {Array<import("./planDeals.js").Participant>} The waiting listings with their open amounts.
   */
  #waitingListings(kind, productId) {
    return this.#store
      .listListings({ kind, productId })
      .sort((first, second) => first.queuePosition - second.queuePosition)
      .map((listing) => ({
        id: listing.id,
        userId: listing.userId,
        openAmount: matchableAmount(listing, this.#store.listDealsOfListing(listing.id)),
      }))
      .filter((participant) => participant.openAmount > 0);
  }

  /**
   * Returns the rule that says which waiting orders and offers of a product may deal with each other.
   *
   * A user is never matched with themself, and an order and offer whose deal
   * was rejected or expired are not matched with each other again.
   *
   * @param {string} productId - Product of the orders and offers.
   * @returns {(order: import("./planDeals.js").Participant, offer: import("./planDeals.js").Participant) => boolean} The rule.
   */
  #pairRule(productId) {
    const declinedDeals = this.#store.listDeals({ productId }).filter(isDeclined);
    const declinedPairs = new Set(declinedDeals.map((deal) => pairKey(deal.orderId, deal.offerId)));
    return (order, offer) => order.userId !== offer.userId && !declinedPairs.has(pairKey(order.id, offer.id));
  }

  /**
   * Proposes every deal that the waiting orders and offers of a product allow.
   *
   * @param {string} productId - Product to match.
   * @returns {void}
   */
  #proposeDeals(productId) {
    const orders = this.#waitingListings(LISTING_KINDS.ORDER, productId);
    const offers = this.#waitingListings(LISTING_KINDS.OFFER, productId);
    const createdAt = this.#now();
    const expiresAt = new Date(createdAt.getTime() + this.#dealApprovalTimeoutMs);
    for (const planned of planDeals(orders, offers, this.#pairRule(productId))) {
      const order = this.#store.findListing(planned.orderId);
      const offer = this.#store.findListing(planned.offerId);
      this.#store.saveDeal(createDeal({ order, offer, amount: planned.amount, createdAt, expiresAt }));
    }
  }
}
