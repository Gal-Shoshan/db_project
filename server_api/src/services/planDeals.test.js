/**
 * @file Tests for planning deals: amounts, queue order, forbidden pairs and filling as much as possible.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planDeals } from "./planDeals.js";

const RANDOM_ROUNDS = 300;
const MAX_QUEUE_LENGTH = 4;
const MAX_OPEN_AMOUNT = 4;
const FORBIDDEN_PAIR_SHARE = 0.35;

/**
 * Builds a waiting order or offer.
 *
 * @param {string} id - Identifier, also used as the user unless one is given.
 * @param {number} openAmount - Amount that waits for a partner.
 * @param {string} [userId=id] - User who placed it.
 * @returns {import("./planDeals.js").Participant} The participant.
 */
const participant = (id, openAmount, userId = id) => ({ id, userId, openAmount });

/**
 * Allows every pair except a user with themself.
 *
 * @param {import("./planDeals.js").Participant} order - The order.
 * @param {import("./planDeals.js").Participant} offer - The offer.
 * @returns {boolean} True when two different users placed them.
 */
const isOtherUser = (order, offer) => order.userId !== offer.userId;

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
 * Builds a random queue of waiting participants.
 *
 * @param {() => number} random - The random number generator.
 * @param {string} prefix - Start of each identifier.
 * @returns {Array<import("./planDeals.js").Participant>} One to four participants with amounts of one to four.
 */
function randomQueue(random, prefix) {
  const length = 1 + Math.floor(random() * MAX_QUEUE_LENGTH);
  return Array.from({ length }, (_, index) =>
    participant(`${prefix}${index}`, 1 + Math.floor(random() * MAX_OPEN_AMOUNT)),
  );
}

/**
 * Builds a random rule that forbids about a third of the pairs.
 *
 * @param {() => number} random - The random number generator.
 * @param {ReadonlyArray<import("./planDeals.js").Participant>} orders - The orders.
 * @param {ReadonlyArray<import("./planDeals.js").Participant>} offers - The offers.
 * @returns {(order: import("./planDeals.js").Participant, offer: import("./planDeals.js").Participant) => boolean} The rule.
 */
function randomPairRule(random, orders, offers) {
  const forbiddenPairs = new Set();
  for (const order of orders) {
    for (const offer of offers) {
      if (random() < FORBIDDEN_PAIR_SHARE) {
        forbiddenPairs.add(`${order.id}:${offer.id}`);
      }
    }
  }
  return (order, offer) => !forbiddenPairs.has(`${order.id}:${offer.id}`);
}

/**
 * Tries to give one unit of an order a unit of an offer, moving earlier units if needed.
 *
 * @param {number} orderUnit - Index of the order unit.
 * @param {ReadonlyArray<ReadonlyArray<number>>} offerUnitsByOrderUnit - Offer units each order unit may use.
 * @param {Map<number, number>} orderUnitByOfferUnit - Current partner of each used offer unit.
 * @param {Set<number>} triedOfferUnits - Offer units already tried for this order unit.
 * @returns {boolean} True when the order unit got an offer unit.
 */
function assignUnit(orderUnit, offerUnitsByOrderUnit, orderUnitByOfferUnit, triedOfferUnits) {
  for (const offerUnit of offerUnitsByOrderUnit[orderUnit]) {
    if (triedOfferUnits.has(offerUnit)) {
      continue;
    }
    triedOfferUnits.add(offerUnit);
    const currentOrderUnit = orderUnitByOfferUnit.get(offerUnit);
    const isFree =
      currentOrderUnit === undefined ||
      assignUnit(currentOrderUnit, offerUnitsByOrderUnit, orderUnitByOfferUnit, triedOfferUnits);
    if (isFree) {
      orderUnitByOfferUnit.set(offerUnit, orderUnit);
      return true;
    }
  }
  return false;
}

/**
 * Computes the largest total amount any plan can move, by matching single units.
 *
 * This is a second, simpler algorithm that the tests compare planDeals with.
 *
 * @param {ReadonlyArray<import("./planDeals.js").Participant>} orders - The orders.
 * @param {ReadonlyArray<import("./planDeals.js").Participant>} offers - The offers.
 * @param {(order: import("./planDeals.js").Participant, offer: import("./planDeals.js").Participant) => boolean} isPairAllowed - The pair rule.
 * @returns {number} The largest total.
 */
function largestTotal(orders, offers, isPairAllowed) {
  const offerUnits = offers.flatMap((offer) => Array.from({ length: offer.openAmount }, () => offer));
  const offerUnitsByOrderUnit = orders.flatMap((order) =>
    Array.from({ length: order.openAmount }, () =>
      offerUnits.flatMap((offer, offerUnit) => (isPairAllowed(order, offer) ? [offerUnit] : [])),
    ),
  );
  const orderUnitByOfferUnit = new Map();
  return offerUnitsByOrderUnit.filter((_, orderUnit) =>
    assignUnit(orderUnit, offerUnitsByOrderUnit, orderUnitByOfferUnit, new Set()),
  ).length;
}

/**
 * Adds up the planned amounts of each order or offer.
 *
 * @param {ReadonlyArray<import("./planDeals.js").PlannedDeal>} deals - The planned deals.
 * @param {"orderId" | "offerId"} idField - Which side to add up by.
 * @returns {Map<string, number>} The total per identifier.
 */
function totalsBy(deals, idField) {
  const totals = new Map();
  for (const deal of deals) {
    totals.set(deal[idField], (totals.get(deal[idField]) ?? 0) + deal.amount);
  }
  return totals;
}

/**
 * Checks that a plan respects the open amounts and the pair rule.
 *
 * @param {ReadonlyArray<import("./planDeals.js").PlannedDeal>} deals - The planned deals.
 * @param {ReadonlyArray<import("./planDeals.js").Participant>} orders - The orders.
 * @param {ReadonlyArray<import("./planDeals.js").Participant>} offers - The offers.
 * @param {(order: import("./planDeals.js").Participant, offer: import("./planDeals.js").Participant) => boolean} isPairAllowed - The pair rule.
 * @returns {void}
 */
function assertPlanIsValid(deals, orders, offers, isPairAllowed) {
  const orderTotals = totalsBy(deals, "orderId");
  const offerTotals = totalsBy(deals, "offerId");
  for (const order of orders) {
    assert.ok((orderTotals.get(order.id) ?? 0) <= order.openAmount, `order ${order.id} got too much`);
  }
  for (const offer of offers) {
    assert.ok((offerTotals.get(offer.id) ?? 0) <= offer.openAmount, `offer ${offer.id} gave too much`);
  }
  for (const deal of deals) {
    const order = orders.find((candidate) => candidate.id === deal.orderId);
    const offer = offers.find((candidate) => candidate.id === deal.offerId);
    assert.ok(deal.amount > 0, "a deal must have an amount");
    assert.ok(isPairAllowed(order, offer), `pair ${deal.orderId}:${deal.offerId} is forbidden`);
  }
}

/**
 * Checks that the first orders of the queue together get as much as any plan could give them.
 *
 * @param {ReadonlyArray<import("./planDeals.js").PlannedDeal>} deals - The planned deals.
 * @param {ReadonlyArray<import("./planDeals.js").Participant>} orders - The orders, first in the queue first.
 * @param {ReadonlyArray<import("./planDeals.js").Participant>} offers - The offers.
 * @param {(order: import("./planDeals.js").Participant, offer: import("./planDeals.js").Participant) => boolean} isPairAllowed - The pair rule.
 * @returns {void}
 */
function assertEarlierOrdersComeFirst(deals, orders, offers, isPairAllowed) {
  const orderTotals = totalsBy(deals, "orderId");
  let plannedForFirstOrders = 0;
  orders.forEach((order, index) => {
    plannedForFirstOrders += orderTotals.get(order.id) ?? 0;
    const firstOrders = orders.slice(0, index + 1);
    assert.equal(plannedForFirstOrders, largestTotal(firstOrders, offers, isPairAllowed));
  });
}

describe("planDeals", () => {
  it("plans nothing when a queue is empty", () => {
    assert.deepEqual(planDeals([participant("order", 10)], [], isOtherUser), []);
    assert.deepEqual(planDeals([], [participant("offer", 10)], isOtherUser), []);
  });

  it("plans a deal for part of the larger side", () => {
    const deals = planDeals([participant("order", 60)], [participant("offer", 100)], isOtherUser);

    assert.deepEqual(deals, [{ orderId: "order", offerId: "offer", amount: 60 }]);
  });

  it("fills one order from several offers, the earliest offer first", () => {
    const offers = [participant("first", 30), participant("second", 50), participant("third", 50)];

    const deals = planDeals([participant("order", 100)], offers, isOtherUser);

    assert.deepEqual(deals, [
      { orderId: "order", offerId: "first", amount: 30 },
      { orderId: "order", offerId: "second", amount: 50 },
      { orderId: "order", offerId: "third", amount: 20 },
    ]);
  });

  it("splits one offer between several orders, the earliest order first", () => {
    const orders = [participant("first", 40), participant("second", 40), participant("third", 40)];

    const deals = planDeals(orders, [participant("offer", 50)], isOtherUser);

    assert.deepEqual(deals, [
      { orderId: "first", offerId: "offer", amount: 40 },
      { orderId: "second", offerId: "offer", amount: 10 },
    ]);
  });

  it("never matches a user with themself", () => {
    const deals = planDeals(
      [participant("order", 10, "same-user")],
      [participant("offer", 10, "same-user")],
      isOtherUser,
    );

    assert.deepEqual(deals, []);
  });

  it("moves an earlier order to another offer when that fills a later order too", () => {
    const orders = [participant("order-v", 10, "v"), participant("order-u", 10, "u")];
    const offers = [participant("offer-w", 10, "w"), participant("offer-u", 10, "u")];

    const deals = planDeals(orders, offers, isOtherUser);

    assert.deepEqual(deals, [
      { orderId: "order-v", offerId: "offer-u", amount: 10 },
      { orderId: "order-u", offerId: "offer-w", amount: 10 },
    ]);
  });

  it("keeps the amount of an earlier order when a later order competes for the same offer", () => {
    const orders = [participant("first", 10), participant("second", 10)];
    const offers = [participant("shared", 10), participant("other", 5)];

    const deals = planDeals(orders, offers, (order, offer) => !(order.id === "second" && offer.id === "other"));

    assert.deepEqual(deals, [
      { orderId: "first", offerId: "shared", amount: 5 },
      { orderId: "first", offerId: "other", amount: 5 },
      { orderId: "second", offerId: "shared", amount: 5 },
    ]);
  });

  it("moves the largest possible total and serves earlier orders first on random queues", () => {
    const random = createRandom(2026);
    for (let round = 0; round < RANDOM_ROUNDS; round += 1) {
      const orders = randomQueue(random, "order");
      const offers = randomQueue(random, "offer");
      const isPairAllowed = randomPairRule(random, orders, offers);

      const deals = planDeals(orders, offers, isPairAllowed);

      assertPlanIsValid(deals, orders, offers, isPairAllowed);
      assertEarlierOrdersComeFirst(deals, orders, offers, isPairAllowed);
    }
  });
});
