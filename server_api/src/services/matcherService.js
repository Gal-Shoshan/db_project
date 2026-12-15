/**
 * @file The matcher's use cases: placing and cancelling orders and offers, proposing deals, and approving, rejecting and expiring them.
 *
 * A proposed deal and an approved deal both hold their amount, so an order or
 * offer is never matched beyond its amount. Rejecting or expiring a deal frees
 * the amount, and the matcher looks for other partners right away. A rejected
 * deal's row is deleted, and its order and offer are stored as a rejected
 * pair that is never proposed again. All data lives in the database; the
 * service reaches it only through the DB service.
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
import { planLowering } from "./planLowering.js";

const MYSQL_MISSING_REFERENCE_ERRNO = 1452;
const LISTING_ID_PATTERN = /^\d{1,10}$/;

/**
 * What the service needs to run.
 *
 * @typedef {object} MatcherServiceOptions
 * @property {import("../database/dbService.js").DbService} db - The database service.
 * @property {() => Date} now - Returns the current time.
 * @property {number} dealApprovalTimeoutMs - How long both sides have to approve a proposed deal, in milliseconds.
 */

/**
 * What a country sends to place an order or an offer.
 *
 * @typedef {object} ListingRequest
 * @property {string} userId - Country that places it.
 * @property {string} productId - Product to import or export.
 * @property {number} amount - Whole amount ordered or offered, at least 1.
 */

/**
 * What a country sends to set its total ordered or offered amount of one product.
 *
 * @typedef {object} ListingTotalRequest
 * @property {string} userId - Country that orders or offers.
 * @property {string} productId - Product to import or export.
 * @property {number} amount - The new total of the country's open orders or offers of the product, at least 0.
 */

/**
 * The total after a change, with the lowest total the country may set and the deals the change cancelled.
 *
 * @typedef {object} ListingTotal
 * @property {string} userId - Country that orders or offers.
 * @property {string} productId - Product to import or export.
 * @property {number} amount - The total of the country's open orders or offers of the product.
 * @property {number} minimumAmount - Amount already received (orders) or sent (offers) in approved deals; the total cannot go below it.
 * @property {string[]} cancelledDealIds - Proposed deals that lowering the total cancelled and deleted.
 */

/**
 * Fields the listed orders or offers must match; an undefined field matches all.
 *
 * @typedef {object} ListingFilter
 * @property {string} [userId] - Country that placed the listing.
 * @property {string} [productId] - Product of the listing.
 * @property {string} [status] - State of the listing.
 */

/**
 * Fields the listed deals must match; an undefined field matches all.
 *
 * @typedef {object} DealFilter
 * @property {string} [userId] - Importer or exporter of the deal.
 * @property {string} [productId] - Product of the deal.
 * @property {string} [status] - State of the deal.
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
 * Returns the error for an answer to a deal that is no longer proposed.
 *
 * @param {import("../models/deal.js").Deal} deal - The deal.
 * @returns {MatcherError} The error.
 */
function dealNotProposedError(deal) {
  return new MatcherError(
    ERROR_CODES.DEAL_NOT_PROPOSED,
    `The deal ${deal.id} is ${deal.status}; only a proposed deal can be approved or rejected.`,
  );
}

/**
 * Returns the error for a total below what the country already received or sent.
 *
 * @param {"order" | "offer"} kind - Whether the total is ordered or offered.
 * @param {number} minimumAmount - The lowest total allowed.
 * @returns {MatcherError} The error.
 */
function amountTooLowError(kind, minimumAmount) {
  const message =
    kind === LISTING_KINDS.ORDER
      ? `The amount ordered can't be lower than the amount received (${minimumAmount}).`
      : `The amount offered can't be lower than the ordered amount (${minimumAmount}).`;
  return new MatcherError(ERROR_CODES.AMOUNT_TOO_LOW, message);
}

/**
 * Turns the database's missing-reference error into a request error.
 *
 * @param {unknown} error - The thrown error.
 * @returns {unknown} A MatcherError when the country or product does not exist, otherwise the error itself.
 */
function toUnknownReferenceError(error) {
  if (error?.errno !== MYSQL_MISSING_REFERENCE_ERRNO) {
    return error;
  }
  return new MatcherError(ERROR_CODES.INVALID_REQUEST, "userId must be a known country and productId a known product.");
}

/**
 * Groups deals by the order and the offer they belong to.
 *
 * @param {ReadonlyArray<import("../models/deal.js").Deal>} deals - The deals.
 * @returns {Map<string, import("../models/deal.js").Deal[]>} The deals of each listing id.
 */
function groupDealsByListing(deals) {
  const dealsByListingId = new Map();
  for (const deal of deals) {
    for (const listingId of [deal.orderId, deal.offerId]) {
      dealsByListingId.set(listingId, [...(dealsByListingId.get(listingId) ?? []), deal]);
    }
  }
  return dealsByListingId;
}

/**
 * Matches import orders with export offers and tracks the deals between them.
 *
 * Every change runs in one database transaction, and changes run one at a
 * time, so the matcher never plans with amounts another change is altering.
 */
export class MatcherService {
  #db;
  #now;
  #dealApprovalTimeoutMs;
  #lastWrite = Promise.resolve();

  /**
   * Creates the service.
   *
   * @param {MatcherServiceOptions} options - The DB service, the clock and the approval timeout.
   */
  constructor({ db, now, dealApprovalTimeoutMs }) {
    this.#db = db;
    this.#now = now;
    this.#dealApprovalTimeoutMs = dealApprovalTimeoutMs;
  }

  /**
   * Places an order or an offer at the end of its product's queue and proposes the deals it makes possible.
   *
   * @param {"order" | "offer"} kind - Whether the country wants to import or to export.
   * @param {ListingRequest} request - The country, product and amount.
   * @returns {Promise<import("../models/listing.js").ListingSummary>} The new listing with the amounts already in deals.
   * @throws {MatcherError} If the country or the product does not exist.
   */
  async placeListing(kind, { userId, productId, amount }) {
    try {
      return await this.#write(async (db) => {
        const listing = await this.#insertListing(db, kind, { userId, productId, amount });
        await this.#proposeDeals(db, productId);
        return this.#summarize(db, listing);
      });
    } catch (error) {
      throw toUnknownReferenceError(error);
    }
  }

  /**
   * Sets a country's total ordered or offered amount of one product, raising or lowering it in one transaction.
   *
   * Raising places a new listing for the difference. Lowering takes the
   * amount off the country's open listings, newest first: first what no deal
   * holds, then deals that wait for approval, which are cancelled and deleted.
   * Approved deals are never touched, and the total cannot go below what the
   * country already received (orders) or sent (offers). The freed partners
   * are matched again.
   *
   * @param {"order" | "offer"} kind - Whether the country imports or exports.
   * @param {ListingTotalRequest} request - The country, product and new total.
   * @returns {Promise<ListingTotal>} The total after the change.
   * @throws {MatcherError} If the new total is lower than the minimum, or the country or product does not exist.
   */
  async setListingTotal(kind, { userId, productId, amount }) {
    try {
      return await this.#write(async (db) => {
        const listings = (await this.#listingsOf(db, kind, { userId, productId })).filter(
          (listing) => listing.cancelledAt === null,
        );
        const currentAmount = listings.reduce((total, listing) => total + listing.amount, 0);
        const minimumAmount =
          kind === LISTING_KINDS.ORDER
            ? await db.sumImportedAmount(userId, productId)
            : await db.sumExportedAmount(userId, productId);
        let cancelledDealIds = [];
        if (amount > currentAmount) {
          await this.#insertListing(db, kind, { userId, productId, amount: amount - currentAmount });
        } else if (amount < currentAmount) {
          if (amount < minimumAmount) {
            throw amountTooLowError(kind, minimumAmount);
          }
          cancelledDealIds = await this.#lowerListings(db, listings, currentAmount - amount);
        }
        await this.#proposeDeals(db, productId);
        return { userId, productId, amount, minimumAmount, cancelledDealIds };
      });
    } catch (error) {
      throw toUnknownReferenceError(error);
    }
  }

  /**
   * Returns one order or offer.
   *
   * @param {"order" | "offer"} kind - Kind of the listing.
   * @param {string} listingId - Identifier of the listing.
   * @returns {Promise<import("../models/listing.js").ListingSummary>} The listing with its amounts.
   * @throws {MatcherError} If no listing of this kind has the id.
   */
  async getListing(kind, listingId) {
    return this.#summarize(this.#db, await this.#requireListing(this.#db, kind, listingId));
  }

  /**
   * Lists the orders or the offers, oldest first.
   *
   * @param {"order" | "offer"} kind - Kind of the listings.
   * @param {ListingFilter} [filter={}] - Fields the listings must match.
   * @returns {Promise<Array<import("../models/listing.js").ListingSummary>>} The matching listings with their amounts.
   */
  async listListings(kind, { userId, productId, status } = {}) {
    const query = { userId, productId };
    const listings = kind === LISTING_KINDS.ORDER ? await this.#db.listOrders(query) : await this.#db.listOffers(query);
    const summaries = await Promise.all(listings.map((listing) => this.#summarize(this.#db, listing)));
    return summaries.filter((summary) => status === undefined || summary.status === status);
  }

  /**
   * Cancels an open order or offer: its unmatched amount is withdrawn and its proposed deals are rejected.
   *
   * Approved deals stay. The partners of the rejected deals get their amounts
   * back and are matched again.
   *
   * @param {"order" | "offer"} kind - Kind of the listing.
   * @param {string} listingId - Identifier of the listing.
   * @param {string} [userId] - Country that cancels it; when given, the listing must be its own.
   * @returns {Promise<import("../models/listing.js").ListingSummary>} The cancelled listing.
   * @throws {MatcherError} If the listing does not exist, belongs to another country, or is already filled or cancelled.
   */
  async cancelListing(kind, listingId, userId) {
    return this.#write(async (db) => {
      const listing = await this.#requireListing(db, kind, listingId);
      if (userId !== undefined && listing.userId !== userId) {
        throw new MatcherError(
          ERROR_CODES.NOT_YOUR_COUNTRY,
          `The ${kind} ${listingId} belongs to another country; only its own country can cancel it.`,
        );
      }
      const { status } = await this.#summarize(db, listing);
      if (status !== LISTING_STATUSES.OPEN) {
        throw new MatcherError(
          ERROR_CODES.LISTING_NOT_OPEN,
          `The ${kind} ${listingId} is ${status}; only an open ${kind} can be cancelled.`,
        );
      }
      listing.cancelledAt = this.#now();
      await db.cancelListing(listing.id, listing.cancelledAt);
      const proposedDeals = (await db.listProposalsOfListing(listing.id)).filter(
        (deal) => deal.status === DEAL_STATUSES.PROPOSED,
      );
      for (const deal of proposedDeals) {
        await this.#reject(db, deal, listing.userId);
      }
      await this.#proposeDeals(db, listing.productId);
      return this.#summarize(db, listing);
    });
  }

  /**
   * Returns one deal.
   *
   * @param {string} dealId - Identifier of the deal.
   * @returns {Promise<import("../models/deal.js").Deal>} The deal.
   * @throws {MatcherError} If no deal has the id.
   */
  async getDeal(dealId) {
    return copyDeal(await this.#requireDeal(this.#db, dealId));
  }

  /**
   * Returns one deal that the country is one side of.
   *
   * @param {string} dealId - Identifier of the deal.
   * @param {string} userId - The country that asks.
   * @returns {Promise<import("../models/deal.js").Deal>} The deal.
   * @throws {MatcherError} If no deal has the id, or the country is neither its importer nor its exporter.
   */
  async getDealOfParty(dealId, userId) {
    return copyDeal(await this.#requireDealParty(this.#db, dealId, userId));
  }

  /**
   * Lists the deals proposed this calendar year (UTC), oldest first.
   *
   * Older deals stay stored and still count in the amounts of their orders
   * and offers; they are only left out of this list.
   *
   * @param {DealFilter} [filter={}] - Fields the deals must match.
   * @returns {Promise<Array<import("../models/deal.js").Deal>>} The matching deals.
   */
  async listDeals(filter = {}) {
    return this.#db.listProposals({ ...filter, year: this.#now().getUTCFullYear() });
  }

  /**
   * Records that one side approves a proposed deal; the deal is approved once both sides have.
   *
   * An approved deal is added to the trade history in the same transaction.
   *
   * @param {string} dealId - Identifier of the deal.
   * @param {string} userId - The importer or the exporter of the deal.
   * @returns {Promise<import("../models/deal.js").Deal>} The deal after the approval.
   * @throws {MatcherError} If the deal does not exist, the country is not one of its sides, or it is no longer proposed.
   */
  async approveDeal(dealId, userId) {
    return this.#answerDeal(dealId, userId, async (db, deal) => {
      if (userId === deal.importerId) {
        deal.importerApproved = true;
      } else {
        deal.exporterApproved = true;
      }
      if (deal.importerApproved && deal.exporterApproved) {
        deal.status = DEAL_STATUSES.APPROVED;
        deal.resolvedAt = this.#now();
        await db.recordTrade(deal);
      }
      await db.updateProposal(deal);
    });
  }

  /**
   * Rejects a proposed deal for one side, deletes it, frees its amount on both sides and matches them again.
   *
   * Either side may reject until both have approved, also after approving.
   * The order and offer are stored as a rejected pair, so they are never
   * proposed to each other again, also after a restart.
   *
   * @param {string} dealId - Identifier of the deal.
   * @param {string} userId - The importer or the exporter of the deal.
   * @returns {Promise<import("../models/deal.js").Deal>} The rejected deal.
   * @throws {MatcherError} If the deal does not exist, the country is not one of its sides, or it is no longer proposed.
   */
  async rejectDeal(dealId, userId) {
    return this.#answerDeal(dealId, userId, async (db, deal) => {
      deal.status = DEAL_STATUSES.REJECTED;
      deal.rejectedBy = userId;
      deal.resolvedAt = this.#now();
      await db.insertRejectedPair(deal.orderId, deal.offerId);
      await db.deleteProposal(deal.id);
      await this.#proposeDeals(db, deal.productId);
    });
  }

  /**
   * Expires every proposed deal whose approval time has passed, and matches the freed amounts again.
   *
   * @returns {Promise<number>} How many deals expired.
   */
  async expireOverdueDeals() {
    return this.#write(async (db) => {
      const overdueDeals = await db.listOverdueProposals(this.#now());
      await this.#expire(db, overdueDeals);
      return overdueDeals.length;
    });
  }

  /**
   * Runs a change in one transaction, after every change that started before it has finished.
   *
   * @param {(db: import("../database/dbService.js").DbService) => Promise<T>} work - The change.
   * @returns {Promise<T>} What the change returned.
   * @template T
   */
  #write(work) {
    const result = this.#lastWrite.then(() => this.#db.transaction(work));
    this.#lastWrite = result.catch(() => undefined);
    return result;
  }

  /**
   * Applies one side's answer to a proposed deal.
   *
   * A deal whose approval time has passed expires here, and that expiry is
   * kept even though the answer is refused.
   *
   * @param {string} dealId - Identifier of the deal.
   * @param {string} userId - Country that answers.
   * @param {(db: import("../database/dbService.js").DbService, deal: import("../models/deal.js").Deal) => Promise<void>} applyAnswer - Changes and saves the deal.
   * @returns {Promise<import("../models/deal.js").Deal>} The deal after the answer.
   * @throws {MatcherError} If the deal does not exist, the country is not one of its sides, or it is no longer proposed.
   */
  async #answerDeal(dealId, userId, applyAnswer) {
    const outcome = await this.#write(async (db) => {
      const deal = await this.#requireDealParty(db, dealId, userId);
      if (deal.status === DEAL_STATUSES.PROPOSED && this.#isOverdue(deal)) {
        await this.#expire(db, [deal]);
      }
      if (deal.status !== DEAL_STATUSES.PROPOSED) {
        return { error: dealNotProposedError(deal) };
      }
      await applyAnswer(db, deal);
      return { deal: copyDeal(deal) };
    });
    if (outcome.error !== undefined) {
      throw outcome.error;
    }
    return outcome.deal;
  }

  /**
   * Places a listing at the end of its product's queue, without matching it.
   *
   * @param {import("../database/dbService.js").DbService} db - The DB service to write with.
   * @param {"order" | "offer"} kind - Kind of the listing.
   * @param {ListingRequest} request - The country, product and amount.
   * @returns {Promise<import("../models/listing.js").Listing>} The new listing.
   */
  async #insertListing(db, kind, { userId, productId, amount }) {
    const listing = createListing({
      id: String(await db.nextTradeOfferId()),
      kind,
      userId,
      productId,
      amount,
      queuePosition: await db.nextQueuePosition(),
      createdAt: this.#now(),
    });
    await db.insertTradeOffer(listing);
    await db.insertTradeOfferQueue(listing);
    return listing;
  }

  /**
   * Returns the stored orders or offers that match a filter.
   *
   * @param {import("../database/dbService.js").DbService} db - The DB service to read with.
   * @param {"order" | "offer"} kind - Kind of the listings.
   * @param {{userId?: string, productId?: string}} query - Fields the listings must match.
   * @returns {Promise<Array<import("../models/listing.js").Listing>>} The listings, oldest first.
   */
  #listingsOf(db, kind, query) {
    return kind === LISTING_KINDS.ORDER ? db.listOrders(query) : db.listOffers(query);
  }

  /**
   * Lowers open listings by a total amount: unmatched amounts first, then proposed deals, which are deleted.
   *
   * A listing lowered to 0 is cancelled; one lowered to its approved amount is filled.
   *
   * @param {import("../database/dbService.js").DbService} db - The DB service to write with.
   * @param {ReadonlyArray<import("../models/listing.js").Listing>} listings - The country's open listings of the product, oldest first.
   * @param {number} reduction - How much to take off their total.
   * @returns {Promise<string[]>} The ids of the deleted deals.
   */
  async #lowerListings(db, listings, reduction) {
    const lowerable = [];
    for (const listing of [...listings].reverse()) {
      const deals = await db.listProposalsOfListing(listing.id);
      lowerable.push({
        id: listing.id,
        amount: listing.amount,
        approvedAmount: summarizeListing(listing, deals).approvedAmount,
        proposedDeals: deals.filter((deal) => deal.status === DEAL_STATUSES.PROPOSED).reverse(),
      });
    }
    const { newAmounts, cancelledDealIds } = planLowering(lowerable, reduction);
    for (const dealId of cancelledDealIds) {
      await db.deleteProposal(dealId);
    }
    for (const [listingId, newAmount] of newAmounts) {
      if (newAmount === 0) {
        await db.cancelListing(listingId, this.#now());
      } else {
        await db.updateListingAmount(listingId, newAmount);
      }
    }
    return cancelledDealIds;
  }

  /**
   * Returns a listing as callers see it.
   *
   * @param {import("../database/dbService.js").DbService} db - The DB service to read with.
   * @param {import("../models/listing.js").Listing} listing - The stored listing.
   * @returns {Promise<import("../models/listing.js").ListingSummary>} The listing with its amounts.
   */
  async #summarize(db, listing) {
    return summarizeListing(listing, await db.listProposalsOfListing(listing.id));
  }

  /**
   * Returns the stored listing of the given kind and id.
   *
   * @param {import("../database/dbService.js").DbService} db - The DB service to read with.
   * @param {"order" | "offer"} kind - Kind of the listing.
   * @param {string} listingId - Identifier of the listing.
   * @returns {Promise<import("../models/listing.js").Listing>} The listing.
   * @throws {MatcherError} If no listing of this kind has the id.
   */
  async #requireListing(db, kind, listingId) {
    const listing = LISTING_ID_PATTERN.test(listingId) ? await db.findListing(listingId) : undefined;
    if (listing === undefined || listing.kind !== kind) {
      throw new MatcherError(ERROR_CODES.NOT_FOUND, `There is no ${kind} with the id ${listingId}.`);
    }
    return listing;
  }

  /**
   * Returns the stored deal with the given id.
   *
   * @param {import("../database/dbService.js").DbService} db - The DB service to read with.
   * @param {string} dealId - Identifier of the deal.
   * @returns {Promise<import("../models/deal.js").Deal>} The deal.
   * @throws {MatcherError} If no deal has the id.
   */
  async #requireDeal(db, dealId) {
    const deal = await db.findProposal(dealId);
    if (deal === undefined) {
      throw new MatcherError(ERROR_CODES.NOT_FOUND, `There is no deal with the id ${dealId}.`);
    }
    return deal;
  }

  /**
   * Returns a stored deal that the country is one side of.
   *
   * @param {import("../database/dbService.js").DbService} db - The DB service to read with.
   * @param {string} dealId - Identifier of the deal.
   * @param {string} userId - Country that answers the deal.
   * @returns {Promise<import("../models/deal.js").Deal>} The deal.
   * @throws {MatcherError} If the deal does not exist or the country is not one of its sides.
   */
  async #requireDealParty(db, dealId, userId) {
    const deal = await this.#requireDeal(db, dealId);
    if (!isDealParty(deal, userId)) {
      throw new MatcherError(
        ERROR_CODES.NOT_A_DEAL_PARTY,
        `The user ${userId} is neither the importer nor the exporter of the deal ${dealId}.`,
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
   * Marks a proposed deal as rejected and saves it, which frees its amount on both sides.
   *
   * @param {import("../database/dbService.js").DbService} db - The DB service to write with.
   * @param {import("../models/deal.js").Deal} deal - The proposed deal.
   * @param {string} userId - Country that rejects it.
   * @returns {Promise<void>}
   */
  async #reject(db, deal, userId) {
    deal.status = DEAL_STATUSES.REJECTED;
    deal.rejectedBy = userId;
    deal.resolvedAt = this.#now();
    await db.updateProposal(deal);
  }

  /**
   * Marks proposed deals as expired, then matches the freed amounts again.
   *
   * A side that did not answer in time moves to the end of its queue, so a
   * country that never answers cannot keep holding the amounts of new
   * partners. A side that approved keeps its place.
   *
   * @param {import("../database/dbService.js").DbService} db - The DB service to write with.
   * @param {ReadonlyArray<import("../models/deal.js").Deal>} deals - Proposed deals whose approval time has passed.
   * @returns {Promise<void>}
   */
  async #expire(db, deals) {
    for (const deal of deals) {
      deal.status = DEAL_STATUSES.EXPIRED;
      deal.resolvedAt = this.#now();
      await db.updateProposal(deal);
      await this.#requeueSidesWithoutAnswer(db, deal);
    }
    for (const productId of new Set(deals.map((deal) => deal.productId))) {
      await this.#proposeDeals(db, productId);
    }
  }

  /**
   * Moves the order and the offer of an expired deal to the end of the queue, unless their country approved.
   *
   * @param {import("../database/dbService.js").DbService} db - The DB service to write with.
   * @param {import("../models/deal.js").Deal} deal - The expired deal.
   * @returns {Promise<void>}
   */
  async #requeueSidesWithoutAnswer(db, deal) {
    if (!deal.importerApproved) {
      await db.requeueListing(deal.orderId, await db.nextQueuePosition());
    }
    if (!deal.exporterApproved) {
      await db.requeueListing(deal.offerId, await db.nextQueuePosition());
    }
  }

  /**
   * Returns the listings that still wait for a partner, first in the queue first.
   *
   * @param {ReadonlyArray<import("../models/listing.js").Listing>} listings - Listings of one kind and product.
   * @param {Map<string, import("../models/deal.js").Deal[]>} dealsByListingId - The product's deals, by listing.
   * @returns {Array<import("./planDeals.js").Participant>} The waiting listings with their open amounts.
   */
  #waitingParticipants(listings, dealsByListingId) {
    return [...listings]
      .sort((first, second) => first.queuePosition - second.queuePosition)
      .map((listing) => ({
        id: listing.id,
        userId: listing.userId,
        openAmount: matchableAmount(listing, dealsByListingId.get(listing.id) ?? []),
      }))
      .filter((participant) => participant.openAmount > 0);
  }

  /**
   * Returns the rule that says which waiting orders and offers of a product may deal with each other.
   *
   * A country is never matched with itself, and an order and offer whose deal
   * was rejected or expired are not matched with each other again.
   *
   * @param {ReadonlyArray<import("../models/deal.js").Deal>} productDeals - Every deal of the product.
   * @param {ReadonlyArray<{orderId: string, offerId: string}>} rejectedPairs - The product's stored rejected pairs.
   * @returns {(order: import("./planDeals.js").Participant, offer: import("./planDeals.js").Participant) => boolean} The rule.
   */
  #pairRule(productDeals, rejectedPairs) {
    const declinedPairs = new Set([
      ...productDeals.filter(isDeclined).map((deal) => pairKey(deal.orderId, deal.offerId)),
      ...rejectedPairs.map((pair) => pairKey(pair.orderId, pair.offerId)),
    ]);
    return (order, offer) => order.userId !== offer.userId && !declinedPairs.has(pairKey(order.id, offer.id));
  }

  /**
   * Proposes every deal that the waiting orders and offers of a product allow.
   *
   * @param {import("../database/dbService.js").DbService} db - The DB service to write with.
   * @param {string} productId - Product to match.
   * @returns {Promise<void>}
   */
  async #proposeDeals(db, productId) {
    const orders = await db.listOrders({ productId });
    const offers = await db.listOffers({ productId });
    const productDeals = await db.listProposals({ productId });
    const dealsByListingId = groupDealsByListing(productDeals);
    const listingsById = new Map([...orders, ...offers].map((listing) => [listing.id, listing]));
    const createdAt = this.#now();
    const expiresAt = new Date(createdAt.getTime() + this.#dealApprovalTimeoutMs);
    const plannedDeals = planDeals(
      this.#waitingParticipants(orders, dealsByListingId),
      this.#waitingParticipants(offers, dealsByListingId),
      this.#pairRule(productDeals, await db.listRejectedPairs(productId)),
    );
    for (const planned of plannedDeals) {
      const order = listingsById.get(planned.orderId);
      const offer = listingsById.get(planned.offerId);
      await db.insertProposal(createDeal({ order, offer, amount: planned.amount, createdAt, expiresAt }));
    }
  }
}
