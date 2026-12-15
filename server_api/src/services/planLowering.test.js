/**
 * @file Tests for planning a lower total: unmatched amounts first, then proposed deals, never approved deals.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planLowering } from "./planLowering.js";

/**
 * Builds an open listing.
 *
 * @param {string} id - Identifier.
 * @param {number} amount - Amount ordered or offered.
 * @param {number} approvedAmount - Amount in approved deals.
 * @param {number[]} [proposedAmounts=[]] - Amounts of its proposed deals, newest first.
 * @returns {import("./planLowering.js").LowerableListing} The listing.
 */
const listing = (id, amount, approvedAmount, proposedAmounts = []) => ({
  id,
  amount,
  approvedAmount,
  proposedDeals: proposedAmounts.map((dealAmount, index) => ({ id: `${id}-d${index + 1}`, amount: dealAmount })),
});

describe("planLowering", () => {
  it("changes nothing for a reduction of 0", () => {
    const plan = planLowering([listing("A", 10, 0, [5])], 0);

    assert.deepEqual([...plan.newAmounts], []);
    assert.deepEqual(plan.cancelledDealIds, []);
  });

  it("takes the unmatched amounts of every listing, newest first, before cancelling any deal", () => {
    const plan = planLowering([listing("new", 30, 0, [20]), listing("old", 50, 10, [30])], 15);

    assert.deepEqual([...plan.newAmounts], [
      ["new", 20],
      ["old", 45],
    ]);
    assert.deepEqual(plan.cancelledDealIds, []);
  });

  it("cancels proposed deals, newest first, once the unmatched amounts are gone", () => {
    const plan = planLowering([listing("A", 100, 20, [30, 40])], 50);

    assert.deepEqual([...plan.newAmounts], [["A", 50]]);
    assert.deepEqual(plan.cancelledDealIds, ["A-d1", "A-d2"]);
  });

  it("keeps what a cancelled deal frees beyond the reduction as unmatched amount", () => {
    const plan = planLowering([listing("A", 60, 0, [60])], 10);

    assert.deepEqual([...plan.newAmounts], [["A", 50]]);
    assert.deepEqual(plan.cancelledDealIds, ["A-d1"]);
  });

  it("lowers down to the approved amounts but not below them", () => {
    const plan = planLowering([listing("A", 40, 25, [15]), listing("B", 10, 0)], 25);

    assert.deepEqual([...plan.newAmounts], [
      ["B", 0],
      ["A", 25],
    ]);
    assert.throws(() => planLowering([listing("A", 40, 25, [15])], 16), RangeError);
  });
});
