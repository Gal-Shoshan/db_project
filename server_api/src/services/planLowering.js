/**
 * @file Plans how to lower a country's total ordered or offered amount of one product across its open listings.
 *
 * The amount comes off what no deal holds first, then off deals that wait for
 * approval, which are cancelled. Approved deals are never touched, so a
 * listing never goes below its approved amount.
 */

/**
 * An open listing as the plan sees it.
 *
 * @typedef {object} LowerableListing
 * @property {string} id - Identifier of the listing.
 * @property {number} amount - Amount ordered or offered now.
 * @property {number} approvedAmount - Amount in deals that both sides approved.
 * @property {ReadonlyArray<{id: string, amount: number}>} proposedDeals - Deals that wait for approval, newest first.
 */

/**
 * What lowering changes.
 *
 * @typedef {object} LoweringPlan
 * @property {Map<string, number>} newAmounts - The new amount of each listing that changes.
 * @property {string[]} cancelledDealIds - The proposed deals to cancel.
 */

/**
 * Returns the amount of a listing that no deal holds.
 *
 * @param {LowerableListing} listing - The listing.
 * @returns {number} The unmatched amount.
 */
const unmatchedAmountOf = (listing) =>
  listing.amount - listing.approvedAmount - listing.proposedDeals.reduce((total, deal) => total + deal.amount, 0);

/**
 * Plans lowering the listings' total by a given amount.
 *
 * Listings are lowered newest first. The unmatched amounts of all listings
 * go first; only then are proposed deals cancelled, newest first. When a
 * cancelled deal frees more than is still needed, the rest stays in its
 * listing as unmatched amount.
 *
 * @param {ReadonlyArray<LowerableListing>} listings - The country's open listings of the product, newest first.
 * @param {number} reduction - How much to take off the total, at least 0.
 * @returns {LoweringPlan} The new amounts and the deals to cancel.
 * @throws {RangeError} If the reduction is larger than the amounts outside approved deals.
 */
export function planLowering(listings, reduction) {
  const lowerable = listings.reduce((total, listing) => total + listing.amount - listing.approvedAmount, 0);
  if (reduction > lowerable) {
    throw new RangeError(`Only ${lowerable} can be taken off; ${reduction} was asked for.`);
  }
  const newAmounts = new Map();
  const cancelledDealIds = [];
  let remaining = reduction;

  /**
   * Takes up to the given amount off a listing and off what is still to take.
   *
   * @param {LowerableListing} listing - The listing.
   * @param {number} available - Most that may come off it now.
   */
  const takeFrom = (listing, available) => {
    const taken = Math.min(available, remaining);
    newAmounts.set(listing.id, (newAmounts.get(listing.id) ?? listing.amount) - taken);
    remaining -= taken;
  };

  for (const listing of listings) {
    if (remaining > 0 && unmatchedAmountOf(listing) > 0) {
      takeFrom(listing, unmatchedAmountOf(listing));
    }
  }
  for (const listing of listings) {
    for (const deal of listing.proposedDeals) {
      if (remaining === 0) {
        break;
      }
      cancelledDealIds.push(deal.id);
      takeFrom(listing, deal.amount);
    }
  }
  return { newAmounts, cancelledDealIds };
}
