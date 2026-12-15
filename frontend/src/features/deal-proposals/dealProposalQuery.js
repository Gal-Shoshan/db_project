/**
 * @file Reads and writes the filters and sort order of a Deal Proposals list in the URL query string.
 *
 * Keeping the state in the URL lets the browser's Back and Forward buttons
 * step through it. Unknown values are dropped and fall back to the defaults
 * instead of failing.
 */

import { DEAL_SORT_OPTIONS, DEAL_STATUS_CHOICES, DEFAULT_DEAL_SORT } from "./dealProposalsConfig.js";

/**
 * The filters and sort order of a Deal Proposals list.
 *
 * @typedef {object} DealProposalQuery
 * @property {string[]} statuses - Selected statuses; empty for every status.
 * @property {string[]} countries - Selected country names; empty for every country.
 * @property {string} sort - Sort order id.
 */

const PARAMS = Object.freeze({
  statuses: "status",
  countries: "country",
  sort: "sort",
});
const STATUS_IDS = DEAL_STATUS_CHOICES.map((choice) => choice.id);
const SORT_IDS = new Set(DEAL_SORT_OPTIONS.map((option) => option.id));

/**
 * Filter values that select every deal.
 *
 * @type {Readonly<Pick<DealProposalQuery, "statuses" | "countries">>}
 */
export const NO_DEAL_FILTERS = Object.freeze({ statuses: [], countries: [] });

/**
 * Returns the list state described by URL query parameters.
 *
 * @param {URLSearchParams} searchParams - The URL query parameters.
 * @param {ReadonlyArray<string>} countryNames - Countries the list can filter by, in display order.
 * @returns {DealProposalQuery} The filters and sort order.
 */
export function parseDealProposalQuery(searchParams, countryNames) {
  const requestedStatuses = searchParams.getAll(PARAMS.statuses);
  const requestedCountries = searchParams.getAll(PARAMS.countries);
  const sort = searchParams.get(PARAMS.sort);
  return {
    statuses: STATUS_IDS.filter((id) => requestedStatuses.includes(id)),
    countries: countryNames.filter((name) => requestedCountries.includes(name)),
    sort: SORT_IDS.has(sort) ? sort : DEFAULT_DEAL_SORT,
  };
}

/**
 * Returns the URL query parameters that describe a list state, leaving out every default value.
 *
 * @param {DealProposalQuery} query - The filters and sort order.
 * @returns {URLSearchParams} The query parameters.
 */
export function toDealProposalSearchParams(query) {
  const params = new URLSearchParams();
  query.statuses.forEach((status) => params.append(PARAMS.statuses, status));
  query.countries.forEach((name) => params.append(PARAMS.countries, name));
  if (query.sort !== DEFAULT_DEAL_SORT) params.set(PARAMS.sort, query.sort);
  return params;
}

/**
 * Returns how many filters are in use; each selected status and country counts as one.
 *
 * @param {Pick<DealProposalQuery, "statuses" | "countries">} filters - The filter values.
 * @returns {number} The number of active filters.
 */
export function countActiveDealFilters(filters) {
  return filters.statuses.length + filters.countries.length;
}
