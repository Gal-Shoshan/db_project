/**
 * @file Filtering and sorting a Deal Proposals list by status, country, amount and product name.
 *
 * These are pure functions over the list, so the same rules can later be
 * applied to deals fetched from the matcher. Within a filter group any
 * selected value may match; every group in use must match.
 */

import { DEAL_STATUSES, getDealStatus } from "./dealProposals.js";

const STATUS_ORDER = Object.values(DEAL_STATUSES);

/**
 * Compares two deals by product name from A to Z, then by country and code.
 *
 * @param {import("./dealProposals.js").DealProposal} left - First deal.
 * @param {import("./dealProposals.js").DealProposal} right - Second deal.
 * @returns {number} Negative when left comes first.
 */
const compareByProductName = (left, right) =>
  left.productName.localeCompare(right.productName) ||
  left.countryName.localeCompare(right.countryName) ||
  left.id.localeCompare(right.id);

/**
 * Compares two deals by country from A to Z, then by product name.
 *
 * @param {import("./dealProposals.js").DealProposal} left - First deal.
 * @param {import("./dealProposals.js").DealProposal} right - Second deal.
 * @returns {number} Negative when left comes first.
 */
const compareByCountry = (left, right) =>
  left.countryName.localeCompare(right.countryName) || compareByProductName(left, right);

/**
 * Compares two deals by status, deals that wait for the user first, then by product name.
 *
 * @param {import("./dealProposals.js").DealProposal} left - First deal.
 * @param {import("./dealProposals.js").DealProposal} right - Second deal.
 * @returns {number} Negative when left comes first.
 */
const compareByStatus = (left, right) =>
  STATUS_ORDER.indexOf(getDealStatus(left)) - STATUS_ORDER.indexOf(getDealStatus(right)) ||
  compareByProductName(left, right);

/**
 * Comparators by sort order id.
 *
 * @type {Readonly<Record<string, function(object, object): number>>}
 */
const COMPARATORS = Object.freeze({
  status: compareByStatus,
  "amount-desc": (left, right) => right.amount - left.amount || compareByProductName(left, right),
  "amount-asc": (left, right) => left.amount - right.amount || compareByProductName(left, right),
  "product-asc": compareByProductName,
  "country-asc": compareByCountry,
});

/**
 * Returns the countries of the deals, from A to Z, each once.
 *
 * @param {ReadonlyArray<import("./dealProposals.js").DealProposal>} deals - The deals.
 * @returns {string[]} The country names.
 */
export function listDealCountries(deals) {
  return [...new Set(deals.map((deal) => deal.countryName))].sort((left, right) => left.localeCompare(right));
}

/**
 * Returns whether a value passes a filter group: an empty group lets every value pass.
 *
 * @param {ReadonlyArray<string>} selected - Values selected in the group.
 * @param {string} value - The deal's value.
 * @returns {boolean} True when the value passes.
 */
const passesGroup = (selected, value) => selected.length === 0 || selected.includes(value);

/**
 * Returns the deals that pass the selected statuses and countries, in the chosen sort order.
 *
 * @param {ReadonlyArray<import("./dealProposals.js").DealProposal>} deals - The whole list.
 * @param {import("./dealProposalQuery.js").DealProposalQuery} query - The filters and sort order.
 * @returns {import("./dealProposals.js").DealProposal[]} The deals to show.
 */
export function searchDealProposals(deals, query) {
  const matching = deals.filter(
    (deal) => passesGroup(query.statuses, getDealStatus(deal)) && passesGroup(query.countries, deal.countryName),
  );
  return matching.sort(COMPARATORS[query.sort]);
}
