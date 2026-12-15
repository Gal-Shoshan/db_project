/**
 * @file Hook that keeps a Deal Proposals list's filters and sort order in the URL.
 */

import { useSearchParams } from "react-router";
import { parseDealProposalQuery, toDealProposalSearchParams } from "./dealProposalQuery.js";

/**
 * Returns the list state read from the URL, and a function that writes changes back to it.
 *
 * Each change adds a browser history entry, so Back and Forward step through the filters and sort orders.
 *
 * @param {ReadonlyArray<string>} countryNames - Countries the list can filter by.
 * @returns {{query: import("./dealProposalQuery.js").DealProposalQuery, updateQuery: function(Partial<import("./dealProposalQuery.js").DealProposalQuery>): void}}
 *   The current state, and the function that applies changes to it.
 */
export function useDealProposalQuery(countryNames) {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = parseDealProposalQuery(searchParams, countryNames);

  /**
   * Applies changes to the filters or the sort order.
   *
   * @param {Partial<import("./dealProposalQuery.js").DealProposalQuery>} changes - Changed values.
   */
  const updateQuery = (changes) => {
    setSearchParams(toDealProposalSearchParams({ ...query, ...changes }));
  };

  return { query, updateQuery };
}
