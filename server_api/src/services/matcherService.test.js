/**
 * @file Tests for the matcher's use cases: proposing deals, held amounts, approval, rejection, expiry, cancelling and queue order.
 *
 * They run against the MySQL database, each inside a transaction that is
 * rolled back afterwards, with real country and product ids.
 */

import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { ERROR_CODES } from "../errors.js";
import { LISTING_KINDS } from "../models/listing.js";
import { DATABASE_SKIP_REASON, TestDatabasePool } from "../testing/testDatabase.js";
import { MatcherService } from "./matcherService.js";

const { ORDER, OFFER } = LISTING_KINDS;
const WHEAT = "15";
const RICE = "27";
const APPROVAL_TIMEOUT_MS = 60_000;
const START_TIME_MS = Date.UTC(2026, 0, 1);
const SIMULATION_STEPS = 200;
const MAX_SIMULATION_AMOUNT = 9;

/**
 * Country ids from the Countries table, under the role each one plays in the tests.
 *
 * @type {Readonly<Record<string, string>>}
 */
const COUNTRY = Object.freeze({
  importer: "1",
  exporter: "2",
  supplier: "3",
  supplierA: "4",
  supplierB: "7",
  importerA: "8",
  importerB: "9",
  importerC: "10",
  trader: "11",
  stranger: "12",
  silentSupplier: "13",
  silentImporter: "14",
  ana: "16",
  ben: "1",
  chen: "2",
  dov: "3",
});

const SIMULATION_USERS = [COUNTRY.ana, COUNTRY.ben, COUNTRY.chen, COUNTRY.dov];
const SIMULATION_PRODUCTS = [WHEAT, RICE];

let databasePool;
let openDatabases = [];

/**
 * A matcher service for a test, with a clock the test moves.
 *
 * @typedef {object} TestMatcher
 * @property {MatcherService} service - The service under test.
 * @property {(milliseconds: number) => void} advanceClock - Moves the service's clock forward.
 * @property {import("../database/dbService.js").DbService} db - The DB service the matcher uses, for checking stored rows.
 */

/**
 * Creates a matcher service on empty matcher tables and a clock that only the test moves.
 *
 * @returns {Promise<TestMatcher>} The service and its clock control.
 */
async function createTestMatcher() {
  const testDatabase = await databasePool.open();
  openDatabases.push(testDatabase);
  let currentTimeMs = START_TIME_MS;
  const service = new MatcherService({
    db: testDatabase.db,
    now: () => new Date(currentTimeMs),
    dealApprovalTimeoutMs: APPROVAL_TIMEOUT_MS,
  });
  return {
    service,
    db: testDatabase.db,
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
 * @returns {Promise<import("../models/listing.js").ListingSummary>} The new order.
 */
const orderWheat = (service, userId, amount) =>
  service.placeListing(ORDER, { userId, productId: WHEAT, amount });

/**
 * Places an export offer for wheat.
 *
 * @param {MatcherService} service - The service under test.
 * @param {string} userId - The exporter.
 * @param {number} amount - Amount offered.
 * @returns {Promise<import("../models/listing.js").ListingSummary>} The new offer.
 */
const offerWheat = (service, userId, amount) =>
  service.placeListing(OFFER, { userId, productId: WHEAT, amount });

/**
 * Lists the deals as short rows that are easy to compare.
 *
 * @param {MatcherService} service - The service under test.
 * @param {import("./matcherService.js").DealFilter} [filter={}] - Fields the deals must match.
 * @returns {Promise<Array<[string, string, number, string]>>} Importer, exporter, amount and status of each deal, oldest first.
 */
const dealRows = async (service, filter = {}) =>
  (await service.listDeals(filter)).map((deal) => [deal.importerId, deal.exporterId, deal.amount, deal.status]);

/**
 * Returns a check that an error is a matcher error with the given code.
 *
 * @param {string} code - One of ERROR_CODES.
 * @returns {(error: unknown) => boolean} The check, for assert.rejects.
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
 * @returns {Promise<void>}
 */
async function placeRandomListing({ service }, random) {
  await service.placeListing(pick(random, [ORDER, OFFER]), {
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
 * @returns {Promise<void>}
 */
async function answerRandomDeal({ service }, random) {
  const proposedDeals = await service.listDeals({ status: "proposed" });
  if (proposedDeals.length === 0) {
    return;
  }
  const deal = pick(random, proposedDeals);
  const userId = pick(random, [deal.importerId, deal.exporterId]);
  if (random() < 0.6) {
    await service.approveDeal(deal.id, userId);
  } else {
    await service.rejectDeal(deal.id, userId);
  }
}

/**
 * Cancels a random open order or offer, if there is one.
 *
 * @param {TestMatcher} matcher - The service under test and its clock.
 * @param {() => number} random - The random number generator.
 * @returns {Promise<void>}
 */
async function cancelRandomListing({ service }, random) {
  const kind = pick(random, [ORDER, OFFER]);
  const openListings = await service.listListings(kind, { status: "open" });
  if (openListings.length > 0) {
    await service.cancelListing(kind, pick(random, openListings).id);
  }
}

/**
 * Lets some time pass and expires the deals that are overdue.
 *
 * @param {TestMatcher} matcher - The service under test and its clock.
 * @returns {Promise<void>}
 */
async function letDealsExpire({ service, advanceClock }) {
  advanceClock(APPROVAL_TIMEOUT_MS / 2);
  await service.expireOverdueDeals();
}

/**
 * Checks that no order or offer holds more than its amount and that every held amount is in its summary.
 *
 * @param {MatcherService} service - The service under test.
 * @returns {Promise<void>}
 */
async function assertNoListingIsOverfilled(service) {
  for (const kind of [ORDER, OFFER]) {
    for (const listing of await service.listListings(kind)) {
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
 * @param {TestMatcher} matcher - The service under test and its DB service.
 * @param {string} productId - The product to check.
 * @returns {Promise<void>}
 */
async function assertNoMatchIsMissed({ service, db }, productId) {
  const declinedPairs = new Set([
    ...(await service.listDeals({ productId }))
      .filter((deal) => deal.status === "expired")
      .map((deal) => `${deal.orderId}:${deal.offerId}`),
    ...(await db.listRejectedPairs(productId)).map((pair) => `${pair.orderId}:${pair.offerId}`),
  ]);
  const waitingOffers = (await service.listListings(OFFER, { productId })).filter(isWaiting);
  for (const order of (await service.listListings(ORDER, { productId })).filter(isWaiting)) {
    for (const offer of waitingOffers) {
      const couldMatch = order.userId !== offer.userId && !declinedPairs.has(`${order.id}:${offer.id}`);
      assert.ok(!couldMatch, `order ${order.id} and offer ${offer.id} both wait for a partner`);
    }
  }
}

describe("MatcherService on the database", { skip: DATABASE_SKIP_REASON }, () => {
  before(() => {
    databasePool = new TestDatabasePool();
  });

  afterEach(async () => {
    for (const testDatabase of openDatabases) {
      await testDatabase.rollback();
    }
    openDatabases = [];
  });

  after(async () => {
    await databasePool.close();
  });

  describe("MatcherService proposing deals", () => {
    it("proposes a deal for part of an offer when an order arrives", async () => {
      const { service } = await createTestMatcher();
      const offer = await offerWheat(service, COUNTRY.exporter, 100);

      const order = await orderWheat(service, COUNTRY.importer, 60);

      assert.deepEqual(await dealRows(service), [[COUNTRY.importer, COUNTRY.exporter, 60, "proposed"]]);
      assert.equal(order.proposedAmount, 60);
      assert.equal(order.unmatchedAmount, 0);
      assert.equal((await service.getListing(OFFER, offer.id)).unmatchedAmount, 40);
    });

    it("proposes a deal when the offer arrives after the order", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 60);

      const offer = await offerWheat(service, COUNTRY.exporter, 100);

      assert.deepEqual(await dealRows(service), [[COUNTRY.importer, COUNTRY.exporter, 60, "proposed"]]);
      assert.equal(offer.proposedAmount, 60);
    });

    it("matches only orders and offers of the same product", async () => {
      const { service } = await createTestMatcher();
      await service.placeListing(OFFER, { userId: COUNTRY.exporter, productId: RICE, amount: 100 });

      const order = await orderWheat(service, COUNTRY.importer, 60);

      assert.deepEqual(await dealRows(service), []);
      assert.equal(order.unmatchedAmount, 60);
    });

    it("fills an order from several suppliers", async () => {
      const { service } = await createTestMatcher();
      await offerWheat(service, COUNTRY.supplierA, 30);
      await offerWheat(service, COUNTRY.supplierB, 50);

      const order = await orderWheat(service, COUNTRY.importer, 100);

      assert.deepEqual(await dealRows(service), [
        [COUNTRY.importer, COUNTRY.supplierA, 30, "proposed"],
        [COUNTRY.importer, COUNTRY.supplierB, 50, "proposed"],
      ]);
      assert.equal(order.unmatchedAmount, 20);
    });

    it("gives one supplier deals with several importers", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importerA, 30);
      await orderWheat(service, COUNTRY.importerB, 50);

      const offer = await offerWheat(service, COUNTRY.supplier, 100);

      assert.deepEqual(await dealRows(service), [
        [COUNTRY.importerA, COUNTRY.supplier, 30, "proposed"],
        [COUNTRY.importerB, COUNTRY.supplier, 50, "proposed"],
      ]);
      assert.equal(offer.unmatchedAmount, 20);
    });

    it("never matches a user with their own offer", async () => {
      const { service } = await createTestMatcher();
      await offerWheat(service, COUNTRY.trader, 50);

      await orderWheat(service, COUNTRY.trader, 50);

      assert.deepEqual(await dealRows(service), []);
    });
  });

  describe("MatcherService held amounts", () => {
    it("gives an order no more matches while proposed deals cover its amount", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.supplierA, 50);

      const laterOffer = await offerWheat(service, COUNTRY.supplierB, 50);

      assert.deepEqual(await dealRows(service), [[COUNTRY.importer, COUNTRY.supplierA, 50, "proposed"]]);
      assert.equal(laterOffer.unmatchedAmount, 50);
    });

    it("gives an order no more matches after its deals are approved", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.supplierA, 50);
      const [deal] = await service.listDeals();
      await service.approveDeal(deal.id, COUNTRY.importer);
      await service.approveDeal(deal.id, COUNTRY.supplierA);

      await offerWheat(service, COUNTRY.supplierB, 50);

      assert.deepEqual(await dealRows(service), [[COUNTRY.importer, COUNTRY.supplierA, 50, "approved"]]);
    });

    it("matches the user again when they order more", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.supplierA, 50);
      await offerWheat(service, COUNTRY.supplierB, 50);

      const secondOrder = await orderWheat(service, COUNTRY.importer, 30);

      assert.deepEqual(await dealRows(service), [
        [COUNTRY.importer, COUNTRY.supplierA, 50, "proposed"],
        [COUNTRY.importer, COUNTRY.supplierB, 30, "proposed"],
      ]);
      assert.equal(secondOrder.proposedAmount, 30);
    });
  });

  describe("MatcherService approving and rejecting", () => {
    it("approves a deal only when both sides have approved", async () => {
      const { service } = await createTestMatcher();
      const order = await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.exporter, 50);
      const [deal] = await service.listDeals();

      const afterImporter = await service.approveDeal(deal.id, COUNTRY.importer);
      const afterExporter = await service.approveDeal(deal.id, COUNTRY.exporter);

      assert.equal(afterImporter.status, "proposed");
      assert.equal(afterImporter.importerApproved, true);
      assert.equal(afterExporter.status, "approved");
      assert.equal((await service.getListing(ORDER, order.id)).status, "filled");
      assert.equal((await service.getListing(ORDER, order.id)).approvedAmount, 50);
    });

    it("deletes a rejected deal, stores its pair, frees both sides and proposes the next supplier", async () => {
      const { service, db } = await createTestMatcher();
      const order = await orderWheat(service, COUNTRY.importer, 50);
      const firstOffer = await offerWheat(service, COUNTRY.supplierA, 50);
      await offerWheat(service, COUNTRY.supplierB, 50);
      const [deal] = await service.listDeals();

      const rejected = await service.rejectDeal(deal.id, COUNTRY.importer);

      assert.equal(rejected.status, "rejected");
      assert.equal(rejected.rejectedBy, COUNTRY.importer);
      assert.deepEqual(await dealRows(service), [[COUNTRY.importer, COUNTRY.supplierB, 50, "proposed"]]);
      await assert.rejects(() => service.getDeal(deal.id), hasCode(ERROR_CODES.NOT_FOUND));
      assert.deepEqual(await db.listRejectedPairs(WHEAT), [{ orderId: order.id, offerId: firstOffer.id }]);
      assert.equal((await service.getListing(OFFER, firstOffer.id)).unmatchedAmount, 50);
    });

    it("never proposes a rejected order and offer again, also after a restart", async () => {
      const { service, db } = await createTestMatcher();
      const order = await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.supplier, 50);
      const [deal] = await service.listDeals();

      await service.rejectDeal(deal.id, COUNTRY.supplier);
      const restarted = new MatcherService({ db, now: () => new Date(START_TIME_MS), dealApprovalTimeoutMs: APPROVAL_TIMEOUT_MS });
      await restarted.setListingTotal(ORDER, { userId: COUNTRY.importer, productId: WHEAT, amount: 50 });

      assert.deepEqual(await dealRows(restarted), []);
      assert.equal((await restarted.getListing(ORDER, order.id)).unmatchedAmount, 50);
    });

    it("matches a rejected supplier with the next importer", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importerA, 50);
      await offerWheat(service, COUNTRY.supplier, 50);
      const [deal] = await service.listDeals();
      await service.rejectDeal(deal.id, COUNTRY.importerA);

      await orderWheat(service, COUNTRY.importerB, 20);

      assert.deepEqual(await dealRows(service, { status: "proposed" }), [[COUNTRY.importerB, COUNTRY.supplier, 20, "proposed"]]);
    });

    it("lets a side that approved still reject while the other has not answered", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.exporter, 50);
      const [deal] = await service.listDeals();
      await service.approveDeal(deal.id, COUNTRY.importer);

      const rejected = await service.rejectDeal(deal.id, COUNTRY.importer);

      assert.equal(rejected.status, "rejected");
    });

    it("refuses an answer from a user who is not part of the deal", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.exporter, 50);
      const [deal] = await service.listDeals();

      await assert.rejects(() => service.approveDeal(deal.id, COUNTRY.stranger), hasCode(ERROR_CODES.NOT_A_DEAL_PARTY));
      await assert.rejects(() => service.rejectDeal(deal.id, COUNTRY.stranger), hasCode(ERROR_CODES.NOT_A_DEAL_PARTY));
    });

    it("refuses to reject a deal that both sides approved, and any answer to a rejected deal", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.exporter, 50);
      const [deal] = await service.listDeals();
      await service.approveDeal(deal.id, COUNTRY.importer);
      await service.approveDeal(deal.id, COUNTRY.exporter);
      await orderWheat(service, COUNTRY.importer, 20);
      await offerWheat(service, COUNTRY.exporter, 20);
      const [, rejectedDeal] = await service.listDeals();
      await service.rejectDeal(rejectedDeal.id, COUNTRY.exporter);

      await assert.rejects(() => service.rejectDeal(deal.id, COUNTRY.importer), hasCode(ERROR_CODES.DEAL_NOT_PROPOSED));
      await assert.rejects(() => service.approveDeal(rejectedDeal.id, COUNTRY.importer), hasCode(ERROR_CODES.NOT_FOUND));
      assert.equal((await service.getDeal(deal.id)).status, "approved");
    });

    it("reports an unknown deal, and an order asked for as an offer, as not found", async () => {
      const { service } = await createTestMatcher();
      const order = await orderWheat(service, COUNTRY.importer, 50);

      await assert.rejects(() => service.getDeal("missing"), hasCode(ERROR_CODES.NOT_FOUND));
      await assert.rejects(() => service.getListing(OFFER, order.id), hasCode(ERROR_CODES.NOT_FOUND));
    });
  });

  describe("MatcherService queue order", () => {
    it("serves the order that waits longest first", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importerA, 40);
      await orderWheat(service, COUNTRY.importerB, 40);

      await offerWheat(service, COUNTRY.supplier, 50);

      assert.deepEqual(await dealRows(service), [
        [COUNTRY.importerA, COUNTRY.supplier, 40, "proposed"],
        [COUNTRY.importerB, COUNTRY.supplier, 10, "proposed"],
      ]);
    });

    it("takes from the offer that waits longest first", async () => {
      const { service } = await createTestMatcher();
      await offerWheat(service, COUNTRY.supplierA, 40);
      await offerWheat(service, COUNTRY.supplierB, 40);

      await orderWheat(service, COUNTRY.importer, 50);

      assert.deepEqual(await dealRows(service), [
        [COUNTRY.importer, COUNTRY.supplierA, 40, "proposed"],
        [COUNTRY.importer, COUNTRY.supplierB, 10, "proposed"],
      ]);
    });

    it("puts a user who orders more behind the users who already wait", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importerA, 40);
      await orderWheat(service, COUNTRY.importerB, 40);
      const extraOrder = await orderWheat(service, COUNTRY.importerA, 40);

      await offerWheat(service, COUNTRY.supplier, 60);

      assert.deepEqual(await dealRows(service), [
        [COUNTRY.importerA, COUNTRY.supplier, 40, "proposed"],
        [COUNTRY.importerB, COUNTRY.supplier, 20, "proposed"],
      ]);
      assert.equal((await service.getListing(ORDER, extraOrder.id)).unmatchedAmount, 40);
    });

    it("keeps the place of an order whose deal the supplier rejected", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importerA, 40);
      await offerWheat(service, COUNTRY.supplierA, 40);
      await orderWheat(service, COUNTRY.importerB, 40);
      const [deal] = await service.listDeals();
      await service.rejectDeal(deal.id, COUNTRY.supplierA);

      await offerWheat(service, COUNTRY.supplierB, 40);

      assert.deepEqual(await dealRows(service, { status: "proposed" }), [
        [COUNTRY.importerB, COUNTRY.supplierA, 40, "proposed"],
        [COUNTRY.importerA, COUNTRY.supplierB, 40, "proposed"],
      ]);
    });
  });

  describe("MatcherService setting a total", () => {
    it("raises a total with a new listing and lowers it off the unmatched amount first", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 30);
      await offerWheat(service, COUNTRY.supplier, 20);

      const raised = await service.setListingTotal(ORDER, { userId: COUNTRY.importer, productId: WHEAT, amount: 50 });
      const lowered = await service.setListingTotal(ORDER, { userId: COUNTRY.importer, productId: WHEAT, amount: 25 });

      assert.deepEqual(raised, { userId: COUNTRY.importer, productId: WHEAT, amount: 50, minimumAmount: 0, cancelledDealIds: [] });
      assert.equal(lowered.amount, 25);
      assert.deepEqual(lowered.cancelledDealIds, []);
      const orders = await service.listListings(ORDER, { userId: COUNTRY.importer });
      assert.deepEqual(
        orders.map((order) => [order.amount, order.proposedAmount, order.status]),
        [
          [25, 20, "open"],
          [20, 0, "cancelled"],
        ],
      );
    });

    it("cancels and deletes proposed deals once the unmatched amount is gone, and keeps approved deals", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 100);
      await offerWheat(service, COUNTRY.supplierA, 30);
      const [approvedDeal] = await service.listDeals();
      await service.approveDeal(approvedDeal.id, COUNTRY.importer);
      await service.approveDeal(approvedDeal.id, COUNTRY.supplierA);
      await offerWheat(service, COUNTRY.supplierB, 50);
      const proposedDeal = (await service.listDeals({ status: "proposed" }))[0];

      const lowered = await service.setListingTotal(ORDER, { userId: COUNTRY.importer, productId: WHEAT, amount: 40 });

      assert.deepEqual(lowered.cancelledDealIds, [proposedDeal.id]);
      assert.equal(lowered.minimumAmount, 30);
      assert.deepEqual(await dealRows(service), [
        [COUNTRY.importer, COUNTRY.supplierA, 30, "approved"],
        [COUNTRY.importer, COUNTRY.supplierB, 10, "proposed"],
      ]);
    });

    it("refuses a total below the amount received and changes nothing", async () => {
      const { service } = await createTestMatcher();
      const order = await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.supplier, 30);
      const [deal] = await service.listDeals();
      await service.approveDeal(deal.id, COUNTRY.importer);
      await service.approveDeal(deal.id, COUNTRY.supplier);

      await assert.rejects(
        () => service.setListingTotal(ORDER, { userId: COUNTRY.importer, productId: WHEAT, amount: 29 }),
        hasCode(ERROR_CODES.AMOUNT_TOO_LOW),
      );
      await service.setListingTotal(ORDER, { userId: COUNTRY.importer, productId: WHEAT, amount: 30 });

      assert.equal((await service.getListing(ORDER, order.id)).status, "filled");
    });

    it("refuses an offer total below the ordered amount", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 30);
      await offerWheat(service, COUNTRY.supplier, 50);
      const [deal] = await service.listDeals();
      await service.approveDeal(deal.id, COUNTRY.importer);
      await service.approveDeal(deal.id, COUNTRY.supplier);

      await assert.rejects(
        () => service.setListingTotal(OFFER, { userId: COUNTRY.supplier, productId: WHEAT, amount: 29 }),
        hasCode(ERROR_CODES.AMOUNT_TOO_LOW),
      );
      const lowered = await service.setListingTotal(OFFER, { userId: COUNTRY.supplier, productId: WHEAT, amount: 30 });

      assert.equal(lowered.amount, 30);
    });
  });

  describe("MatcherService expiry", () => {
    it("expires a deal that was not approved in time and frees both sides", async () => {
      const { service, advanceClock } = await createTestMatcher();
      const order = await orderWheat(service, COUNTRY.importer, 50);
      const offer = await offerWheat(service, COUNTRY.exporter, 50);
      advanceClock(APPROVAL_TIMEOUT_MS);

      const expiredCount = await service.expireOverdueDeals();

      assert.equal(expiredCount, 1);
      assert.deepEqual(await dealRows(service), [[COUNTRY.importer, COUNTRY.exporter, 50, "expired"]]);
      assert.equal((await service.getListing(ORDER, order.id)).unmatchedAmount, 50);
      assert.equal((await service.getListing(OFFER, offer.id)).unmatchedAmount, 50);
    });

    it("keeps a deal that still has time, and an approved deal", async () => {
      const { service, advanceClock } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.exporter, 50);
      const [deal] = await service.listDeals();
      advanceClock(APPROVAL_TIMEOUT_MS - 1);
      assert.equal(await service.expireOverdueDeals(), 0);
      await service.approveDeal(deal.id, COUNTRY.importer);
      await service.approveDeal(deal.id, COUNTRY.exporter);
      advanceClock(APPROVAL_TIMEOUT_MS);

      assert.equal(await service.expireOverdueDeals(), 0);
      assert.equal((await service.getDeal(deal.id)).status, "approved");
    });

    it("refuses an answer that comes after the approval time", async () => {
      const { service, advanceClock } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.exporter, 50);
      const [deal] = await service.listDeals();
      advanceClock(APPROVAL_TIMEOUT_MS);

      await assert.rejects(() => service.approveDeal(deal.id, COUNTRY.importer), hasCode(ERROR_CODES.DEAL_NOT_PROPOSED));
      assert.equal((await service.getDeal(deal.id)).status, "expired");
    });

    it("moves a supplier who did not answer behind the suppliers who wait", async () => {
      const { service, advanceClock } = await createTestMatcher();
      await offerWheat(service, COUNTRY.silentSupplier, 50);
      await offerWheat(service, COUNTRY.supplierB, 100);
      await orderWheat(service, COUNTRY.importerA, 50);
      const [deal] = await service.listDeals();
      await service.approveDeal(deal.id, COUNTRY.importerA);
      advanceClock(APPROVAL_TIMEOUT_MS);
      await service.expireOverdueDeals();

      await orderWheat(service, COUNTRY.importerB, 50);

      assert.deepEqual(await dealRows(service, { status: "proposed" }), [
        [COUNTRY.importerA, COUNTRY.supplierB, 50, "proposed"],
        [COUNTRY.importerB, COUNTRY.supplierB, 50, "proposed"],
      ]);
    });

    it("keeps the place of the side that approved an expired deal", async () => {
      const { service, advanceClock } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importerA, 50);
      await offerWheat(service, COUNTRY.silentSupplier, 50);
      const [deal] = await service.listDeals();
      await service.approveDeal(deal.id, COUNTRY.importerA);
      advanceClock(APPROVAL_TIMEOUT_MS);
      await service.expireOverdueDeals();
      await orderWheat(service, COUNTRY.importerB, 50);
      await orderWheat(service, COUNTRY.importerC, 50);

      await offerWheat(service, COUNTRY.supplierB, 50);

      assert.deepEqual(await dealRows(service, { status: "proposed" }), [
        [COUNTRY.importerB, COUNTRY.silentSupplier, 50, "proposed"],
        [COUNTRY.importerA, COUNTRY.supplierB, 50, "proposed"],
      ]);
    });

    it("moves an importer who did not answer behind the importers who wait", async () => {
      const { service, advanceClock } = await createTestMatcher();
      await orderWheat(service, COUNTRY.silentImporter, 50);
      await offerWheat(service, COUNTRY.supplierA, 50);
      await orderWheat(service, COUNTRY.importerB, 50);
      await orderWheat(service, COUNTRY.importerC, 50);
      advanceClock(APPROVAL_TIMEOUT_MS);
      await service.expireOverdueDeals();

      await offerWheat(service, COUNTRY.supplierB, 50);

      assert.deepEqual(await dealRows(service, { status: "proposed" }), [
        [COUNTRY.importerB, COUNTRY.supplierA, 50, "proposed"],
        [COUNTRY.importerC, COUNTRY.supplierB, 50, "proposed"],
      ]);
    });
  });

  describe("MatcherService cancelling", () => {
    it("rejects the proposed deals of a cancelled order and keeps its approved deals", async () => {
      const { service } = await createTestMatcher();
      const order = await orderWheat(service, COUNTRY.importer, 100);
      await offerWheat(service, COUNTRY.supplierA, 30);
      const [approvedDeal] = await service.listDeals();
      await service.approveDeal(approvedDeal.id, COUNTRY.importer);
      await service.approveDeal(approvedDeal.id, COUNTRY.supplierA);
      const openOffer = await offerWheat(service, COUNTRY.supplierB, 40);

      const cancelled = await service.cancelListing(ORDER, order.id);

      assert.equal(cancelled.status, "cancelled");
      assert.equal(cancelled.approvedAmount, 30);
      assert.equal(cancelled.proposedAmount, 0);
      assert.deepEqual(await dealRows(service), [
        [COUNTRY.importer, COUNTRY.supplierA, 30, "approved"],
        [COUNTRY.importer, COUNTRY.supplierB, 40, "rejected"],
      ]);
      assert.equal((await service.getListing(OFFER, openOffer.id)).unmatchedAmount, 40);
    });

    it("matches the partner of a cancelled offer with another supplier", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 50);
      const firstOffer = await offerWheat(service, COUNTRY.supplierA, 50);
      await offerWheat(service, COUNTRY.supplierB, 50);

      await service.cancelListing(OFFER, firstOffer.id);

      assert.deepEqual(await dealRows(service, { status: "proposed" }), [[COUNTRY.importer, COUNTRY.supplierB, 50, "proposed"]]);
    });

    it("gives a cancelled order no more matches", async () => {
      const { service } = await createTestMatcher();
      const order = await orderWheat(service, COUNTRY.importer, 50);
      await service.cancelListing(ORDER, order.id);

      await offerWheat(service, COUNTRY.supplier, 50);

      assert.deepEqual(await dealRows(service), []);
    });

    it("refuses to cancel an order that is filled or already cancelled", async () => {
      const { service } = await createTestMatcher();
      const filledOrder = await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.supplier, 50);
      const [deal] = await service.listDeals();
      await service.approveDeal(deal.id, COUNTRY.importer);
      await service.approveDeal(deal.id, COUNTRY.supplier);
      const cancelledOrder = await orderWheat(service, COUNTRY.importer, 10);
      await service.cancelListing(ORDER, cancelledOrder.id);

      await assert.rejects(() => service.cancelListing(ORDER, filledOrder.id), hasCode(ERROR_CODES.LISTING_NOT_OPEN));
      await assert.rejects(() => service.cancelListing(ORDER, cancelledOrder.id), hasCode(ERROR_CODES.LISTING_NOT_OPEN));
    });
  });

  describe("MatcherService listing", () => {
    it("filters orders by user, product and status", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importerA, 50);
      const riceOrder = await service.placeListing(ORDER, { userId: COUNTRY.importerA, productId: RICE, amount: 5 });
      const cancelledOrder = await orderWheat(service, COUNTRY.importerB, 20);
      await service.cancelListing(ORDER, cancelledOrder.id);

      assert.equal((await service.listListings(ORDER)).length, 3);
      assert.equal((await service.listListings(ORDER, { userId: COUNTRY.importerA })).length, 2);
      assert.deepEqual(
        (await service.listListings(ORDER, { userId: COUNTRY.importerA, productId: RICE })).map((order) => order.id),
        [riceOrder.id],
      );
      assert.deepEqual(
        (await service.listListings(ORDER, { status: "cancelled" })).map((order) => order.id),
        [cancelledOrder.id],
      );
      assert.deepEqual(await service.listListings(OFFER), []);
    });

    it("filters deals by the user on either side", async () => {
      const { service } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.supplierA, 20);
      await offerWheat(service, COUNTRY.supplierB, 20);

      assert.equal((await service.listDeals({ userId: COUNTRY.importer })).length, 2);
      assert.deepEqual(await dealRows(service, { userId: COUNTRY.supplierB }), [[COUNTRY.importer, COUNTRY.supplierB, 20, "proposed"]]);
      assert.deepEqual(await dealRows(service, { userId: COUNTRY.stranger }), []);
    });
  });

  describe("MatcherService stored data", () => {
    it("adds an approved deal to the trade history, and only once both sides approved", async () => {
      const { service, db } = await createTestMatcher();
      await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.exporter, 50);
      const [deal] = await service.listDeals();

      await service.approveDeal(deal.id, COUNTRY.importer);
      const shippedAfterOneSide = await db.listShippedAmounts(COUNTRY.exporter);
      await service.approveDeal(deal.id, COUNTRY.exporter);

      assert.deepEqual(shippedAfterOneSide, []);
      assert.deepEqual(await db.listShippedAmounts(COUNTRY.exporter), [{ ProductID: 15, ShippedAmount: 50 }]);
    });

    it("lists only the deals of the current year, but keeps older deals in the amounts", async () => {
      const { service, advanceClock } = await createTestMatcher();
      const order = await orderWheat(service, COUNTRY.importer, 50);
      await offerWheat(service, COUNTRY.exporter, 20);
      const [deal] = await service.listDeals();
      await service.approveDeal(deal.id, COUNTRY.importer);
      await service.approveDeal(deal.id, COUNTRY.exporter);

      advanceClock(366 * 24 * 60 * 60 * 1000);

      assert.deepEqual(await service.listDeals(), []);
      assert.equal((await service.getDeal(deal.id)).status, "approved");
      assert.equal((await service.getListing(ORDER, order.id)).approvedAmount, 20);
    });

    it("refuses a country or product that is not in the database", async () => {
      const { service } = await createTestMatcher();

      await assert.rejects(
        () => service.placeListing(ORDER, { userId: "999999", productId: WHEAT, amount: 5 }),
        hasCode(ERROR_CODES.INVALID_REQUEST),
      );
    });
  });

  describe("MatcherService under random use", () => {
    it("never overfills a listing, never misses a match and never matches a user with themself", async () => {
      const matcher = await createTestMatcher();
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
        await pick(random, actions)(matcher, random);

        await assertNoListingIsOverfilled(matcher.service);
        for (const productId of SIMULATION_PRODUCTS) {
          await assertNoMatchIsMissed(matcher, productId);
        }
        assert.ok((await matcher.service.listDeals()).every((deal) => deal.importerId !== deal.exporterId));
      }
      assert.ok((await matcher.service.listDeals({ status: "approved" })).length > 0);
      assert.ok((await matcher.service.listDeals({ status: "expired" })).length > 0);
    });
  });
});
