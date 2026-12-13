/**
 * @file In-memory storage of the listings and deals.
 *
 * Everything is lost when the server stops. The service reaches the data only
 * through this class, so a database can replace it later.
 */

import { isDealParty } from "../models/deal.js";

/**
 * Fields a listing must match to be listed; an undefined field matches every listing.
 *
 * @typedef {object} ListingQuery
 * @property {"order" | "offer"} [kind] - Kind of listing.
 * @property {string} [userId] - User who placed the listing.
 * @property {string} [productId] - Product of the listing.
 */

/**
 * Fields a deal must match to be listed; an undefined field matches every deal.
 *
 * @typedef {object} DealQuery
 * @property {string} [userId] - Importer or exporter of the deal.
 * @property {string} [productId] - Product of the deal.
 * @property {string} [status] - State of the deal.
 */

/**
 * Returns whether a value passes a filter that may be unset.
 *
 * @param {unknown} wanted - The filter value, or undefined for no filter.
 * @param {unknown} actual - The value to compare.
 * @returns {boolean} True when there is no filter or the values are equal.
 */
function matchesFilter(wanted, actual) {
  return wanted === undefined || wanted === actual;
}

/**
 * Keeps the listings and deals in memory, in the order they were saved.
 */
export class TradeStore {
  #listingsById = new Map();
  #dealsById = new Map();
  #dealsByListingId = new Map();
  #lastQueuePosition = 0;

  /**
   * Returns a queue position that is after every position given before.
   *
   * @returns {number} The next position.
   */
  takeNextQueuePosition() {
    this.#lastQueuePosition += 1;
    return this.#lastQueuePosition;
  }

  /**
   * Saves a new listing.
   *
   * @param {import("../models/listing.js").Listing} listing - The listing to keep.
   * @returns {void}
   */
  saveListing(listing) {
    this.#listingsById.set(listing.id, listing);
    this.#dealsByListingId.set(listing.id, []);
  }

  /**
   * Returns the listing with the given id.
   *
   * @param {string} listingId - Identifier of the listing.
   * @returns {import("../models/listing.js").Listing | undefined} The listing, or undefined if there is none.
   */
  findListing(listingId) {
    return this.#listingsById.get(listingId);
  }

  /**
   * Returns the listings that match a query, oldest first.
   *
   * @param {ListingQuery} [query={}] - Fields the listings must match.
   * @returns {Array<import("../models/listing.js").Listing>} The matching listings.
   */
  listListings({ kind, userId, productId } = {}) {
    return [...this.#listingsById.values()].filter(
      (listing) =>
        matchesFilter(kind, listing.kind) &&
        matchesFilter(userId, listing.userId) &&
        matchesFilter(productId, listing.productId),
    );
  }

  /**
   * Saves a new deal and links it to its order and its offer.
   *
   * @param {import("../models/deal.js").Deal} deal - The deal to keep.
   * @returns {void}
   */
  saveDeal(deal) {
    this.#dealsById.set(deal.id, deal);
    this.#dealsByListingId.get(deal.orderId).push(deal);
    this.#dealsByListingId.get(deal.offerId).push(deal);
  }

  /**
   * Returns the deal with the given id.
   *
   * @param {string} dealId - Identifier of the deal.
   * @returns {import("../models/deal.js").Deal | undefined} The deal, or undefined if there is none.
   */
  findDeal(dealId) {
    return this.#dealsById.get(dealId);
  }

  /**
   * Returns the deals that match a query, oldest first.
   *
   * @param {DealQuery} [query={}] - Fields the deals must match.
   * @returns {Array<import("../models/deal.js").Deal>} The matching deals.
   */
  listDeals({ userId, productId, status } = {}) {
    return [...this.#dealsById.values()].filter(
      (deal) =>
        (userId === undefined || isDealParty(deal, userId)) &&
        matchesFilter(productId, deal.productId) &&
        matchesFilter(status, deal.status),
    );
  }

  /**
   * Returns every deal of one order or offer, oldest first.
   *
   * @param {string} listingId - Identifier of the order or offer.
   * @returns {ReadonlyArray<import("../models/deal.js").Deal>} The listing's deals, in any state.
   */
  listDealsOfListing(listingId) {
    return this.#dealsByListingId.get(listingId) ?? [];
  }
}
