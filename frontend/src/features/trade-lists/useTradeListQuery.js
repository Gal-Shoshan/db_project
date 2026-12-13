/**
 * @file Hook that keeps a trade list's filters and sort order in the URL.
 */

import { useSearchParams } from "react-router";

/**
 * Returns the list state read from the URL, and a function that writes changes back to it.
 *
 * Each change adds a browser history entry, so Back and Forward step through the filters and sort orders.
 *
 * @param {import("./tradeListQuery.js").TradeListQueryCodec} codec - Reads and writes the list's state.
 * @returns {{query: import("./tradeListQuery.js").TradeListQuery, updateQuery: function(Partial<import("./tradeListQuery.js").TradeListQuery>): void}}
 *   The current state, and the function that applies changes to it.
 */
export function useTradeListQuery(codec) {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = codec.parse(searchParams);

  /**
   * Applies changes to the filters or the sort order.
   *
   * @param {Partial<import("./tradeListQuery.js").TradeListQuery>} changes - Changed values.
   */
  const updateQuery = (changes) => {
    setSearchParams(codec.toSearchParams({ ...query, ...changes }));
  };

  return { query, updateQuery };
}
