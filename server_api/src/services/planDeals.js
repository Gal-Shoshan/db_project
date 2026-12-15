/**
 * @file Plans the deals between the waiting orders and offers of one product.
 *
 * The plan moves the largest total amount that the allowed pairs permit, so no
 * order or offer is left waiting while a partner for it exists. Orders are
 * served in queue order: an order earlier in the queue never gets less so that
 * a later one gets more. Each amount goes to the earliest offer that can take
 * it. When an order can only use an offer that an earlier order already
 * planned to use, the earlier order moves to another offer and keeps its
 * amount.
 */

const NONE = -1;

/**
 * An order or offer that waits for a partner.
 *
 * @typedef {object} Participant
 * @property {string} id - Identifier of the order or offer.
 * @property {string} userId - User who placed it.
 * @property {number} openAmount - Whole amount that no deal holds yet.
 */

/**
 * A deal the matcher should propose.
 *
 * @typedef {object} PlannedDeal
 * @property {string} orderId - Order the deal fills.
 * @property {string} offerId - Offer the deal takes from.
 * @property {number} amount - Amount of the deal.
 */

/**
 * The amounts of one planning run, indexed by the position of each order and offer in its queue.
 *
 * @typedef {object} Plan
 * @property {number[]} orderOpenAmounts - Amount each order still waits for.
 * @property {number[]} offerOpenAmounts - Amount each offer can still give.
 * @property {boolean[][]} isAllowed - Whether order i may deal with offer j.
 * @property {number[][]} plannedAmounts - Amount planned between order i and offer j.
 */

/**
 * One order taking an amount from an offer, and the offer it gives the same amount back to.
 *
 * @typedef {object} RouteStep
 * @property {number} orderIndex - The order that takes the amount.
 * @property {number} offerIndex - The offer it takes the amount from.
 * @property {number} releasedOfferIndex - The offer it gives the amount back to, or NONE for the order being filled.
 */

/**
 * What a search found: how each offer and each other order can be reached from the order being filled.
 *
 * @typedef {object} Search
 * @property {number[]} offerReachedFrom - For each offer, the order that can take from it, or NONE.
 * @property {number[]} orderDisplacedFrom - For each order, the offer it would give an amount back to, or NONE.
 * @property {boolean[]} isOrderReached - For each order, whether the search already looks from it.
 */

/**
 * Creates an empty plan for the given queues.
 *
 * @param {ReadonlyArray<Participant>} orders - Waiting orders, first in the queue first.
 * @param {ReadonlyArray<Participant>} offers - Waiting offers, first in the queue first.
 * @param {(order: Participant, offer: Participant) => boolean} isPairAllowed - Whether an order may deal with an offer.
 * @returns {Plan} A plan with nothing planned yet.
 */
function createPlan(orders, offers, isPairAllowed) {
  return {
    orderOpenAmounts: orders.map((order) => order.openAmount),
    offerOpenAmounts: offers.map((offer) => offer.openAmount),
    isAllowed: orders.map((order) => offers.map((offer) => isPairAllowed(order, offer))),
    plannedAmounts: orders.map(() => offers.map(() => 0)),
  };
}

/**
 * Adds to the search the orders that already plan to take from an offer.
 *
 * @param {Plan} plan - The plan so far.
 * @param {Search} search - The search to extend.
 * @param {number} offerIndex - The offer that was just reached.
 * @returns {number[]} The orders reached for the first time, which could move away from this offer.
 */
function reachOrdersUsingOffer(plan, search, offerIndex) {
  const reachedOrders = [];
  plan.plannedAmounts.forEach((orderAmounts, orderIndex) => {
    if (orderAmounts[offerIndex] > 0 && !search.isOrderReached[orderIndex]) {
      search.isOrderReached[orderIndex] = true;
      search.orderDisplacedFrom[orderIndex] = offerIndex;
      reachedOrders.push(orderIndex);
    }
  });
  return reachedOrders;
}

/**
 * Adds to the search the offers that an order may take from.
 *
 * @param {Plan} plan - The plan so far.
 * @param {Search} search - The search to extend.
 * @param {number} orderIndex - The order to look from.
 * @returns {number[]} The orders reached for the first time through those offers.
 */
function reachOffersOfOrder(plan, search, orderIndex) {
  const reachedOrders = [];
  plan.isAllowed[orderIndex].forEach((isAllowed, offerIndex) => {
    if (isAllowed && search.offerReachedFrom[offerIndex] === NONE) {
      search.offerReachedFrom[offerIndex] = orderIndex;
      reachedOrders.push(...reachOrdersUsingOffer(plan, search, offerIndex));
    }
  });
  return reachedOrders;
}

/**
 * Finds every offer that could give an amount to an order, directly or by moving other orders.
 *
 * @param {Plan} plan - The plan so far.
 * @param {number} startOrderIndex - The order being filled.
 * @returns {Search} How each reachable offer and order is reached.
 */
function searchFrom(plan, startOrderIndex) {
  const search = {
    offerReachedFrom: plan.offerOpenAmounts.map(() => NONE),
    orderDisplacedFrom: plan.orderOpenAmounts.map(() => NONE),
    isOrderReached: plan.orderOpenAmounts.map((_, orderIndex) => orderIndex === startOrderIndex),
  };
  const ordersToVisit = [startOrderIndex];
  for (let visited = 0; visited < ordersToVisit.length; visited += 1) {
    ordersToVisit.push(...reachOffersOfOrder(plan, search, ordersToVisit[visited]));
  }
  return search;
}

/**
 * Lists the steps that bring an amount from a reached offer back to the order being filled.
 *
 * @param {Search} search - The search that reached the offer.
 * @param {number} targetOfferIndex - The offer that gives the amount.
 * @returns {RouteStep[]} The steps, starting with the order being filled.
 */
function traceRoute(search, targetOfferIndex) {
  const steps = [];
  let offerIndex = targetOfferIndex;
  while (offerIndex !== NONE) {
    const orderIndex = search.offerReachedFrom[offerIndex];
    const releasedOfferIndex = search.orderDisplacedFrom[orderIndex];
    steps.unshift({ orderIndex, offerIndex, releasedOfferIndex });
    offerIndex = releasedOfferIndex;
  }
  return steps;
}

/**
 * Finds a way to give an order more, ending at the earliest offer that can still give.
 *
 * @param {Plan} plan - The plan so far.
 * @param {number} orderIndex - The order being filled.
 * @returns {RouteStep[] | null} The steps to apply, or null when no offer can give the order more.
 */
function findRoute(plan, orderIndex) {
  const search = searchFrom(plan, orderIndex);
  const targetOfferIndex = plan.offerOpenAmounts.findIndex(
    (openAmount, offerIndex) => openAmount > 0 && search.offerReachedFrom[offerIndex] !== NONE,
  );
  return targetOfferIndex === NONE ? null : traceRoute(search, targetOfferIndex);
}

/**
 * Returns the largest amount a route can move.
 *
 * @param {Plan} plan - The plan so far.
 * @param {ReadonlyArray<RouteStep>} steps - The route.
 * @returns {number} The smallest of what the order waits for, what the last offer can give and what each moved order has planned.
 */
function routeAmount(plan, steps) {
  const movedAmounts = steps
    .filter((step) => step.releasedOfferIndex !== NONE)
    .map((step) => plan.plannedAmounts[step.orderIndex][step.releasedOfferIndex]);
  return Math.min(
    plan.orderOpenAmounts[steps[0].orderIndex],
    plan.offerOpenAmounts[steps.at(-1).offerIndex],
    ...movedAmounts,
  );
}

/**
 * Moves an amount along a route and updates the plan.
 *
 * @param {Plan} plan - The plan to change.
 * @param {ReadonlyArray<RouteStep>} steps - The route.
 * @returns {void}
 */
function applyRoute(plan, steps) {
  const amount = routeAmount(plan, steps);
  for (const step of steps) {
    plan.plannedAmounts[step.orderIndex][step.offerIndex] += amount;
    if (step.releasedOfferIndex !== NONE) {
      plan.plannedAmounts[step.orderIndex][step.releasedOfferIndex] -= amount;
    }
  }
  plan.orderOpenAmounts[steps[0].orderIndex] -= amount;
  plan.offerOpenAmounts[steps.at(-1).offerIndex] -= amount;
}

/**
 * Gives one order as much as the offers allow without taking from orders planned before it.
 *
 * @param {Plan} plan - The plan to change.
 * @param {number} orderIndex - The order to fill.
 * @returns {void}
 */
function fillOrder(plan, orderIndex) {
  while (plan.orderOpenAmounts[orderIndex] > 0) {
    const steps = findRoute(plan, orderIndex);
    if (steps === null) {
      return;
    }
    applyRoute(plan, steps);
  }
}

/**
 * Lists the deals of a finished plan.
 *
 * @param {Plan} plan - The finished plan.
 * @param {ReadonlyArray<Participant>} orders - The orders the plan was made for.
 * @param {ReadonlyArray<Participant>} offers - The offers the plan was made for.
 * @returns {PlannedDeal[]} One deal per order and offer with a planned amount, by order and then by offer.
 */
function listPlannedDeals(plan, orders, offers) {
  return plan.plannedAmounts.flatMap((orderAmounts, orderIndex) =>
    orderAmounts
      .map((amount, offerIndex) => ({ orderId: orders[orderIndex].id, offerId: offers[offerIndex].id, amount }))
      .filter((deal) => deal.amount > 0),
  );
}

/**
 * Plans the deals between the waiting orders and offers of one product.
 *
 * @param {ReadonlyArray<Participant>} orders - Waiting orders, first in the queue first.
 * @param {ReadonlyArray<Participant>} offers - Waiting offers, first in the queue first.
 * @param {(order: Participant, offer: Participant) => boolean} isPairAllowed - Whether an order may deal with an offer.
 * @returns {PlannedDeal[]} The deals to propose; they never take more than an open amount.
 */
export function planDeals(orders, offers, isPairAllowed) {
  const plan = createPlan(orders, offers, isPairAllowed);
  orders.forEach((_, orderIndex) => fillOrder(plan, orderIndex));
  return listPlannedDeals(plan, orders, offers);
}
