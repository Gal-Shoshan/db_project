/**
 * @file Tests for the matcher's use cases: proposing deals, held amounts, approval, rejection, expiry, cancelling and queue order.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ERROR_CODES } from "../errors.js";
import { LISTING_KINDS } from "../models/listing.js";
import { TradeStore } from "../repositories/tradeStore.js";
import { MatcherService } from "./matcherService.js";

const { ORDER, OFFER } = LISTING_KINDS;
const WHEAT = "wheat";
const RICE = "rice";
const APPROVAL_TIMEOUT_MS = 60_000;
const START_TIME_MS = Date.UTC(2026, 0, 1);
const SIMULATION_STEPS = 600;
const SIMULATION_USERS = ["ana", "ben", "chen", "dov"];
const SIMULATION_PRODUCTS = [WHEAT, RICE];
const MAX_SIMULATION_AMOUNT = 9;

/**
 * A matcher service for a test, with a clock the test moves.
 *
 * @typedef {object} TestMatcher
 * @property {MatcherService} service - The service under test.
 * @property {(milliseconds: number) => void} advanceClock - Moves the service's clock forward.
 */

/**
 * Creates a matcher service with an empty store and a clock that only the test moves.
 *
 * @returns {TestMatcher} The service and its clock control.
 */
function createTestMatcher() {
  let currentTimeMs = START_TIME_MS;
  const service = new MatcherService({
    store: new TradeStore(),
    now: () => new Date(currentTimeMs),
    dealApprovalTimeoutMs: APPROVAL_TIMEOUT_MS,
  });
  return {
    service,
    advanceClock: (milliseconds) => {
      currentTimeMs += milliseconds;
    },
  };
}

/**
 * Places an import order for wheat.
 *
 * @param {MatcherService} service - The service under test.
 * @param {string} userId - The importer.
 * @param {number} amount - Amount ordered.
 * @returns {import("../models/listing.js").ListingSummary} The new order.
 */
const orderWheat = (service, userId, amount) =>
  service.placeListing(ORDER, { userId, productId: WHEAT, amount });

/**
 * Places an export offer for wheat.
 *
 * @param {MatcherService} service - The service under test.
 * @param {string} userId - The exporter.
 * @param {number} amount - Amount offered.
 * @returns {import("../models/listing.js").ListingSummary} The new offer.
 */
const offerWheat = (service, userId, amount) =>
  service.placeListing(OFFER, { userId, productId: WHEAT, amount });

/**
 * Lists the deals as short rows that are easy to compare.
 *
 * @param {MatcherService} service - The service under test.
 * @param {import("../repositories/tradeStore.js").DealQuery} [filter={}] - Fields the deals must match.
 * @returns {Array<[string, string, number, string]>} Importer, exporter, amount and status of each deal, oldest first.
 */
const dealRows = (service, filter = {}) =>
  service.listDeals(filter).map((deal) => [deal.importerId, deal.exporterId, deal.amount, deal.status]);

/**
 * Returns a check that an error is a matcher error with the given code.
 *
 * @param {string} code - One of ERROR_CODES.
 * @returns {(error: unknown) => boolean} The check, for assert.throws.
 */
const hasCode = (code) => (error) => error.name === "MatcherError" && error.code === code;

/**
 * Returns a repeatable random number generator.
 *
 * @param {number} seed - Starting state; the same seed gives the same numbers.
 * @returns {() => number} A function that returns the next number, from 0 up to but not including 1.
 */
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

/**
 * Picks one item of a list at random.
 *
 * @template Item
 * @param {() => number} random - The random number generator.
 * @param {ReadonlyArray<Item>} items - A list with at least one item.
 * @returns {Item} The picked item.
 */
const pick = (random, items) => items[Math.floor(random() * items.length)];

/**
 * Places a random order or offer.
 *
 * @param {TestMatcher} matcher - The service under test and its clock.
 * @param {() => number} random - The random number generator.
 * @returns {void}
 */
function placeRandomListing({ service }, random) {
  service.placeListing(pick(random, [ORDER, OFFER]), {
    userId: pick(random, SIMULATION_USERS),
    productId: pick(random, SIMULATION_PRODUCTS),
    amount: 1 + Math.floor(random() * MAX_SIMULATION_AMOUNT),
  });
}

/**
 * Approves or rejects a random proposed deal for one of its sides, if there is one.
 *
 * @param {TestMatcher} matcher - The service under test and its clock.
 * @param {() => number} random - The random number generator.
 * @returns {void}
 */
function answerRandomDeal({ service }, random) {
  const proposedDeals = service.listDeals({ status: "proposed" });
  if (proposedDeals.length === 0) {
    return;
  }
  const deal = pick(random, proposedDeals);
  const userId = pick(random, [deal.importerId, deal.exporterId]);
  if (random() < 0.6) {
    service.approveDeal(deal.id, userId);
  } else {
    service.rejectDeal(deal.id, userId);
  }
}

/**
 * Cancels a random open order or offer, if there is one.
 *
 * @param {TestMatcher} matcher - The service under test and its clock.
 * @param {() => number} random - The random number generator.
 * @returns {void}
 */
function cancelRandomListing({ service }, random) {
  const kind = pick(random, [ORDER, OFFER]);
  const openListings = service.listListings(kind, { status: "open" });
  if (openListings.length > 0) {
    service.cancelListing(kind, pick(random, openListings).id);
  }
}

/**
 * Lets some time pass and expires the deals that are overdue.
 *
 * @param {TestMatcher} matcher - The service under test and its clock.
 * @returns {void}
 */
function letDealsExpire({ service, advanceClock }) {
  advanceClock(APPROVAL_TIMEOUT_MS / 2);
  service.expireOverdueDeals();
}

/**
 * Checks that no order or offer holds more than its amount and that every held amount is in its summary.
 *
 * @param {MatcherService} service - The service under test.
 * @returns {void}
 */
function assertNoListingIsOverfilled(service) {
  for (const kind of [ORDER, OFFER]) {
    for (const listing of service.listListings(kind)) {
      assert.ok(listing.unmatchedAmount >= 0, `${kind} ${listing.id} holds more than its amount`);
      assert.equal(listing.proposedAmount + listing.approvedAmount + listing.unmatchedAmount, listing.amount);
    }
  }
}

/**
 * Returns whether an order or offer still waits for a partner.
 *
 * @param {import("../models/listing.js").ListingSummary} listing - The order or offer.
 * @returns {boolean} True for an open listing with an unmatched amount.
 */
const isWaiting = (listing) => listing.status === "open" && listing.unmatchedAmount > 0;

/**
 * Checks that no waiting order and waiting offer of one product could still be matched.
 *
 * @param {MatcherService} service - The service under test.
 * @param {string} productId - The product to check.
 * @returns {void}
 */
function assertNoMatchIsMissed(service, productId) {
  const declinedPairs = new Set(
    service
      .listDeals({ productId })
      .filter((deal) => deal.status === "rejected" || deal.status === "expired")
      .map((deal) => `${deal.orderId}:${deal.offerId}`),
  );
  const waitingOffers = service.listListings(OFFER, { productId }).filter(isWaiting);
  for (const order of service.listListings(ORDER, { productId }).filter(isWaiting)) {
    for (const offer of waitingOffers) {
      const couldMatch = order.userId !== offer.userId && !declinedPairs.has(`${order.id}:${offer.id}`);
      assert.ok(!couldMatch, `order ${order.id} and offer ${offer.id} both wait for a partner`);
    }
  }
}

describe("MatcherService proposing deals", () => {
  it("proposes a deal for part of an offer when an order arrives", () => {
    const { service } = createTestMatcher();
    const offer = offerWheat(service, "exporter", 100);

    const order = orderWheat(service, "importer", 60);

    assert.deepEqual(dealRows(service), [["importer", "exporter", 60, "proposed"]]);
    assert.equal(order.proposedAmount, 60);
    assert.equal(order.unmatchedAmount, 0);
    assert.equal(service.getListing(OFFER, offer.id).unmatchedAmount, 40);
  });

  it("proposes a deal when the offer arrives after the order", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer", 60);

    const offer = offerWheat(service, "exporter", 100);

    assert.deepEqual(dealRows(service), [["importer", "exporter", 60, "proposed"]]);
    assert.equal(offer.proposedAmount, 60);
  });

  it("matches only orders and offers of the same product", () => {
    const { service } = createTestMatcher();
    service.placeListing(OFFER, { userId: "exporter", productId: RICE, amount: 100 });

    const order = orderWheat(service, "importer", 60);

    assert.deepEqual(dealRows(service), []);
    assert.equal(order.unmatchedAmount, 60);
  });

  it("fills an order from several suppliers", () => {
    const { service } = createTestMatcher();
    offerWheat(service, "supplier-a", 30);
    offerWheat(service, "supplier-b", 50);

    const order = orderWheat(service, "importer", 100);

    assert.deepEqual(dealRows(service), [
      ["importer", "supplier-a", 30, "proposed"],
      ["importer", "supplier-b", 50, "proposed"],
    ]);
    assert.equal(order.unmatchedAmount, 20);
  });

  it("gives one supplier deals with several importers", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer-a", 30);
    orderWheat(service, "importer-b", 50);

    const offer = offerWheat(service, "supplier", 100);

    assert.deepEqual(dealRows(service), [
      ["importer-a", "supplier", 30, "proposed"],
      ["importer-b", "supplier", 50, "proposed"],
    ]);
    assert.equal(offer.unmatchedAmount, 20);
  });

  it("never matches a user with their own offer", () => {
    const { service } = createTestMatcher();
    offerWheat(service, "trader", 50);

    orderWheat(service, "trader", 50);

    assert.deepEqual(dealRows(service), []);
  });
});

describe("MatcherService held amounts", () => {
  it("gives an order no more matches while proposed deals cover its amount", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer", 50);
    offerWheat(service, "supplier-a", 50);

    const laterOffer = offerWheat(service, "supplier-b", 50);

    assert.deepEqual(dealRows(service), [["importer", "supplier-a", 50, "proposed"]]);
    assert.equal(laterOffer.unmatchedAmount, 50);
  });

  it("gives an order no more matches after its deals are approved", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer", 50);
    offerWheat(service, "supplier-a", 50);
    const [deal] = service.listDeals();
    service.approveDeal(deal.id, "importer");
    service.approveDeal(deal.id, "supplier-a");

    offerWheat(service, "supplier-b", 50);

    assert.deepEqual(dealRows(service), [["importer", "supplier-a", 50, "approved"]]);
  });

  it("matches the user again when they order more", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer", 50);
    offerWheat(service, "supplier-a", 50);
    offerWheat(service, "supplier-b", 50);

    const secondOrder = orderWheat(service, "importer", 30);

    assert.deepEqual(dealRows(service), [
      ["importer", "supplier-a", 50, "proposed"],
      ["importer", "supplier-b", 30, "proposed"],
    ]);
    assert.equal(secondOrder.proposedAmount, 30);
  });
});

describe("MatcherService approving and rejecting", () => {
  it("approves a deal only when both sides have approved", () => {
    const { service } = createTestMatcher();
    const order = orderWheat(service, "importer", 50);
    offerWheat(service, "exporter", 50);
    const [deal] = service.listDeals();

    const afterImporter = service.approveDeal(deal.id, "importer");
    const afterExporter = service.approveDeal(deal.id, "exporter");

    assert.equal(afterImporter.status, "proposed");
    assert.equal(afterImporter.importerApproved, true);
    assert.equal(afterExporter.status, "approved");
    assert.equal(service.getListing(ORDER, order.id).status, "filled");
    assert.equal(service.getListing(ORDER, order.id).approvedAmount, 50);
  });

  it("frees both sides when one rejects, and proposes the next supplier", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer", 50);
    const firstOffer = offerWheat(service, "supplier-a", 50);
    offerWheat(service, "supplier-b", 50);
    const [deal] = service.listDeals();

    const rejected = service.rejectDeal(deal.id, "importer");

    assert.equal(rejected.status, "rejected");
    assert.equal(rejected.rejectedBy, "importer");
    assert.deepEqual(dealRows(service), [
      ["importer", "supplier-a", 50, "rejected"],
      ["importer", "supplier-b", 50, "proposed"],
    ]);
    assert.equal(service.getListing(OFFER, firstOffer.id).unmatchedAmount, 50);
  });

  it("does not propose the same order and offer again after a rejection", () => {
    const { service } = createTestMatcher();
    const order = orderWheat(service, "importer", 50);
    offerWheat(service, "supplier", 50);
    const [deal] = service.listDeals();

    service.rejectDeal(deal.id, "supplier");

    assert.deepEqual(dealRows(service), [["importer", "supplier", 50, "rejected"]]);
    assert.equal(service.getListing(ORDER, order.id).unmatchedAmount, 50);
  });

  it("matches a rejected supplier with the next importer", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer-a", 50);
    offerWheat(service, "supplier", 50);
    const [deal] = service.listDeals();
    service.rejectDeal(deal.id, "importer-a");

    orderWheat(service, "importer-b", 20);

    assert.deepEqual(dealRows(service, { status: "proposed" }), [["importer-b", "supplier", 20, "proposed"]]);
  });

  it("lets a side that approved still reject while the other has not answered", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer", 50);
    offerWheat(service, "exporter", 50);
    const [deal] = service.listDeals();
    service.approveDeal(deal.id, "importer");

    const rejected = service.rejectDeal(deal.id, "importer");

    assert.equal(rejected.status, "rejected");
  });

  it("refuses an answer from a user who is not part of the deal", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer", 50);
    offerWheat(service, "exporter", 50);
    const [deal] = service.listDeals();

    assert.throws(() => service.approveDeal(deal.id, "stranger"), hasCode(ERROR_CODES.NOT_A_DEAL_PARTY));
    assert.throws(() => service.rejectDeal(deal.id, "stranger"), hasCode(ERROR_CODES.NOT_A_DEAL_PARTY));
  });

  it("refuses an answer to a deal that is no longer proposed", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer", 50);
    offerWheat(service, "exporter", 50);
    const [deal] = service.listDeals();
    service.rejectDeal(deal.id, "exporter");

    assert.throws(() => service.approveDeal(deal.id, "importer"), hasCode(ERROR_CODES.DEAL_NOT_PROPOSED));
  });

  it("reports an unknown deal, and an order asked for as an offer, as not found", () => {
    const { service } = createTestMatcher();
    const order = orderWheat(service, "importer", 50);

    assert.throws(() => service.getDeal("missing"), hasCode(ERROR_CODES.NOT_FOUND));
    assert.throws(() => service.getListing(OFFER, order.id), hasCode(ERROR_CODES.NOT_FOUND));
  });
});

describe("MatcherService queue order", () => {
  it("serves the order that waits longest first", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer-a", 40);
    orderWheat(service, "importer-b", 40);

    offerWheat(service, "supplier", 50);

    assert.deepEqual(dealRows(service), [
      ["importer-a", "supplier", 40, "proposed"],
      ["importer-b", "supplier", 10, "proposed"],
    ]);
  });

  it("takes from the offer that waits longest first", () => {
    const { service } = createTestMatcher();
    offerWheat(service, "supplier-a", 40);
    offerWheat(service, "supplier-b", 40);

    orderWheat(service, "importer", 50);

    assert.deepEqual(dealRows(service), [
      ["importer", "supplier-a", 40, "proposed"],
      ["importer", "supplier-b", 10, "proposed"],
    ]);
  });

  it("puts a user who orders more behind the users who already wait", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer-a", 40);
    orderWheat(service, "importer-b", 40);
    const extraOrder = orderWheat(service, "importer-a", 40);

    offerWheat(service, "supplier", 60);

    assert.deepEqual(dealRows(service), [
      ["importer-a", "supplier", 40, "proposed"],
      ["importer-b", "supplier", 20, "proposed"],
    ]);
    assert.equal(service.getListing(ORDER, extraOrder.id).unmatchedAmount, 40);
  });

  it("keeps the place of an order whose deal the supplier rejected", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer-a", 40);
    offerWheat(service, "supplier-a", 40);
    orderWheat(service, "importer-b", 40);
    const [deal] = service.listDeals();
    service.rejectDeal(deal.id, "supplier-a");

    offerWheat(service, "supplier-b", 40);

    assert.deepEqual(dealRows(service, { status: "proposed" }), [
      ["importer-b", "supplier-a", 40, "proposed"],
      ["importer-a", "supplier-b", 40, "proposed"],
    ]);
  });
});

describe("MatcherService expiry", () => {
  it("expires a deal that was not approved in time and frees both sides", () => {
    const { service, advanceClock } = createTestMatcher();
    const order = orderWheat(service, "importer", 50);
    const offer = offerWheat(service, "exporter", 50);
    advanceClock(APPROVAL_TIMEOUT_MS);

    const expiredCount = service.expireOverdueDeals();

    assert.equal(expiredCount, 1);
    assert.deepEqual(dealRows(service), [["importer", "exporter", 50, "expired"]]);
    assert.equal(service.getListing(ORDER, order.id).unmatchedAmount, 50);
    assert.equal(service.getListing(OFFER, offer.id).unmatchedAmount, 50);
  });

  it("keeps a deal that still has time, and an approved deal", () => {
    const { service, advanceClock } = createTestMatcher();
    orderWheat(service, "importer", 50);
    offerWheat(service, "exporter", 50);
    const [deal] = service.listDeals();
    advanceClock(APPROVAL_TIMEOUT_MS - 1);
    assert.equal(service.expireOverdueDeals(), 0);
    service.approveDeal(deal.id, "importer");
    service.approveDeal(deal.id, "exporter");
    advanceClock(APPROVAL_TIMEOUT_MS);

    assert.equal(service.expireOverdueDeals(), 0);
    assert.equal(service.getDeal(deal.id).status, "approved");
  });

  it("refuses an answer that comes after the approval time", () => {
    const { service, advanceClock } = createTestMatcher();
    orderWheat(service, "importer", 50);
    offerWheat(service, "exporter", 50);
    const [deal] = service.listDeals();
    advanceClock(APPROVAL_TIMEOUT_MS);

    assert.throws(() => service.approveDeal(deal.id, "importer"), hasCode(ERROR_CODES.DEAL_NOT_PROPOSED));
    assert.equal(service.getDeal(deal.id).status, "expired");
  });

  it("moves a supplier who did not answer behind the suppliers who wait", () => {
    const { service, advanceClock } = createTestMatcher();
    offerWheat(service, "silent-supplier", 50);
    offerWheat(service, "supplier-b", 100);
    orderWheat(service, "importer-a", 50);
    const [deal] = service.listDeals();
    service.approveDeal(deal.id, "importer-a");
    advanceClock(APPROVAL_TIMEOUT_MS);
    service.expireOverdueDeals();

    orderWheat(service, "importer-b", 50);

    assert.deepEqual(dealRows(service, { status: "proposed" }), [
      ["importer-a", "supplier-b", 50, "proposed"],
      ["importer-b", "supplier-b", 50, "proposed"],
    ]);
  });

  it("keeps the place of the side that approved an expired deal", () => {
    const { service, advanceClock } = createTestMatcher();
    orderWheat(service, "importer-a", 50);
    offerWheat(service, "silent-supplier", 50);
    const [deal] = service.listDeals();
    service.approveDeal(deal.id, "importer-a");
    advanceClock(APPROVAL_TIMEOUT_MS);
    service.expireOverdueDeals();
    orderWheat(service, "importer-b", 50);
    orderWheat(service, "importer-c", 50);

    offerWheat(service, "supplier-b", 50);

    assert.deepEqual(dealRows(service, { status: "proposed" }), [
      ["importer-b", "silent-supplier", 50, "proposed"],
      ["importer-a", "supplier-b", 50, "proposed"],
    ]);
  });

  it("moves an importer who did not answer behind the importers who wait", () => {
    const { service, advanceClock } = createTestMatcher();
    orderWheat(service, "silent-importer", 50);
    offerWheat(service, "supplier-a", 50);
    orderWheat(service, "importer-b", 50);
    orderWheat(service, "importer-c", 50);
    advanceClock(APPROVAL_TIMEOUT_MS);
    service.expireOverdueDeals();

    offerWheat(service, "supplier-b", 50);

    assert.deepEqual(dealRows(service, { status: "proposed" }), [
      ["importer-b", "supplier-a", 50, "proposed"],
      ["importer-c", "supplier-b", 50, "proposed"],
    ]);
  });
});

describe("MatcherService cancelling", () => {
  it("rejects the proposed deals of a cancelled order and keeps its approved deals", () => {
    const { service } = createTestMatcher();
    const order = orderWheat(service, "importer", 100);
    offerWheat(service, "supplier-a", 30);
    const [approvedDeal] = service.listDeals();
    service.approveDeal(approvedDeal.id, "importer");
    service.approveDeal(approvedDeal.id, "supplier-a");
    const openOffer = offerWheat(service, "supplier-b", 40);

    const cancelled = service.cancelListing(ORDER, order.id);

    assert.equal(cancelled.status, "cancelled");
    assert.equal(cancelled.approvedAmount, 30);
    assert.equal(cancelled.proposedAmount, 0);
    assert.deepEqual(dealRows(service), [
      ["importer", "supplier-a", 30, "approved"],
      ["importer", "supplier-b", 40, "rejected"],
    ]);
    assert.equal(service.getListing(OFFER, openOffer.id).unmatchedAmount, 40);
  });

  it("matches the partner of a cancelled offer with another supplier", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer", 50);
    const firstOffer = offerWheat(service, "supplier-a", 50);
    offerWheat(service, "supplier-b", 50);

    service.cancelListing(OFFER, firstOffer.id);

    assert.deepEqual(dealRows(service, { status: "proposed" }), [["importer", "supplier-b", 50, "proposed"]]);
  });

  it("gives a cancelled order no more matches", () => {
    const { service } = createTestMatcher();
    const order = orderWheat(service, "importer", 50);
    service.cancelListing(ORDER, order.id);

    offerWheat(service, "supplier", 50);

    assert.deepEqual(dealRows(service), []);
  });

  it("refuses to cancel an order that is filled or already cancelled", () => {
    const { service } = createTestMatcher();
    const filledOrder = orderWheat(service, "importer", 50);
    offerWheat(service, "supplier", 50);
    const [deal] = service.listDeals();
    service.approveDeal(deal.id, "importer");
    service.approveDeal(deal.id, "supplier");
    const cancelledOrder = orderWheat(service, "importer", 10);
    service.cancelListing(ORDER, cancelledOrder.id);

    assert.throws(() => service.cancelListing(ORDER, filledOrder.id), hasCode(ERROR_CODES.LISTING_NOT_OPEN));
    assert.throws(() => service.cancelListing(ORDER, cancelledOrder.id), hasCode(ERROR_CODES.LISTING_NOT_OPEN));
  });
});

describe("MatcherService listing", () => {
  it("filters orders by user, product and status", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer-a", 50);
    const riceOrder = service.placeListing(ORDER, { userId: "importer-a", productId: RICE, amount: 5 });
    const cancelledOrder = orderWheat(service, "importer-b", 20);
    service.cancelListing(ORDER, cancelledOrder.id);

    assert.equal(service.listListings(ORDER).length, 3);
    assert.equal(service.listListings(ORDER, { userId: "importer-a" }).length, 2);
    assert.deepEqual(
      service.listListings(ORDER, { userId: "importer-a", productId: RICE }).map((order) => order.id),
      [riceOrder.id],
    );
    assert.deepEqual(
      service.listListings(ORDER, { status: "cancelled" }).map((order) => order.id),
      [cancelledOrder.id],
    );
    assert.deepEqual(service.listListings(OFFER), []);
  });

  it("filters deals by the user on either side", () => {
    const { service } = createTestMatcher();
    orderWheat(service, "importer", 50);
    offerWheat(service, "supplier-a", 20);
    offerWheat(service, "supplier-b", 20);

    assert.equal(service.listDeals({ userId: "importer" }).length, 2);
    assert.deepEqual(dealRows(service, { userId: "supplier-b" }), [["importer", "supplier-b", 20, "proposed"]]);
    assert.deepEqual(dealRows(service, { userId: "stranger" }), []);
  });
});

describe("MatcherService under random use", () => {
  it("never overfills a listing, never misses a match and never matches a user with themself", () => {
    const matcher = createTestMatcher();
    const random = createRandom(7);
    const actions = [
      placeRandomListing,
      placeRandomListing,
      answerRandomDeal,
      answerRandomDeal,
      cancelRandomListing,
      letDealsExpire,
    ];
    for (let step = 0; step < SIMULATION_STEPS; step += 1) {
      pick(random, actions)(matcher, random);

      assertNoListingIsOverfilled(matcher.service);
      SIMULATION_PRODUCTS.forEach((productId) => assertNoMatchIsMissed(matcher.service, productId));
      assert.ok(matcher.service.listDeals().every((deal) => deal.importerId !== deal.exporterId));
    }
    assert.ok(matcher.service.listDeals({ status: "approved" }).length > 0);
    assert.ok(matcher.service.listDeals({ status: "expired" }).length > 0);
  });
});
