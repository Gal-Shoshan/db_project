/**
 * @file Filters and sort order of a trade list, such as Expected Import or Export Availability, and how they are kept in the URL query string.
 *
 * Every trade list has on/off filters, an upward and a downward trend filter
 * with their own number of years, and one sort order. Keeping the state in the
 * URL lets the browser's Back and Forward buttons step through it. Unknown
 * values are dropped and fall back to the defaults instead of failing.
 */

/**
 * The filters and sort order of a trade list.
 *
 * @typedef {object} TradeListQuery
 * @property {string[]} filters - Ids of the filters in use; empty for none.
 * @property {number} upwardYears - Years the upward trend filter looks back, from MIN_TREND_YEARS to MAX_TREND_YEARS.
 * @property {number} downwardYears - Years the downward trend filter looks back, from MIN_TREND_YEARS to MAX_TREND_YEARS.
 * @property {string} sort - Sort order id.
 */

/**
 * Reads and writes one trade list's state in the URL.
 *
 * @typedef {object} TradeListQueryCodec
 * @property {function(URLSearchParams): TradeListQuery} parse - Returns the state described by URL query parameters.
 * @property {function(TradeListQuery): URLSearchParams} toSearchParams - Returns the parameters for a state, leaving out every default value.
 */

/** Fewest years a trend filter can look back. */
export const MIN_TREND_YEARS = 1;

/** Most years a trend filter can look back. */
export const MAX_TREND_YEARS = 10;

/** Years a trend filter looks back until the user picks another number. */
export const DEFAULT_TREND_YEARS = 3;

/**
 * Numbers of years a trend filter offers, in order.
 *
 * @type {ReadonlyArray<number>}
 */
export const TREND_YEAR_CHOICES = Object.freeze(
  Array.from({ length: MAX_TREND_YEARS - MIN_TREND_YEARS + 1 }, (_, index) => MIN_TREND_YEARS + index),
);

/**
 * Filter values that select every product; the trend years keep their current values.
 *
 * @type {Readonly<Pick<TradeListQuery, "filters">>}
 */
export const NO_TRADE_LIST_FILTERS = Object.freeze({ filters: [] });

const PARAMS = Object.freeze({
  filters: "filter",
  upwardYears: "upwardYears",
  downwardYears: "downwardYears",
  sort: "sort",
});
const WHOLE_NUMBER_PATTERN = /^\d+$/;

/**
 * Returns the number of trend years in a parameter value, or the default when it is missing or out of range.
 *
 * @param {string | null} value - Raw parameter value.
 * @returns {number} The number of years.
 */
function parseTrendYears(value) {
  const years = Number(value);
  const isValid = WHOLE_NUMBER_PATTERN.test(value ?? "") && years >= MIN_TREND_YEARS && years <= MAX_TREND_YEARS;
  return isValid ? years : DEFAULT_TREND_YEARS;
}

/**
 * Returns the reader and writer of one trade list's state.
 *
 * @param {object} settings - The list's choices.
 * @param {ReadonlyArray<string>} settings.filterIds - Ids of every filter, in display order.
 * @param {ReadonlyArray<string>} settings.sortIds - Ids of every sort order.
 * @param {string} settings.defaultSort - Sort order used when none is chosen.
 * @returns {TradeListQueryCodec} The codec.
 */
export function createTradeListQueryCodec({ filterIds, sortIds, defaultSort }) {
  const knownSortIds = new Set(sortIds);

  /**
   * Returns the state described by URL query parameters.
   *
   * @param {URLSearchParams} searchParams - The URL query parameters.
   * @returns {TradeListQuery} The filters and sort order.
   */
  const parse = (searchParams) => {
    const requestedFilters = searchParams.getAll(PARAMS.filters);
    const sort = searchParams.get(PARAMS.sort);
    return {
      filters: filterIds.filter((id) => requestedFilters.includes(id)),
      upwardYears: parseTrendYears(searchParams.get(PARAMS.upwardYears)),
      downwardYears: parseTrendYears(searchParams.get(PARAMS.downwardYears)),
      sort: knownSortIds.has(sort) ? sort : defaultSort,
    };
  };

  /**
   * Returns the URL query parameters for a state, leaving out every default value.
   *
   * @param {TradeListQuery} query - The filters and sort order.
   * @returns {URLSearchParams} The query parameters.
   */
  const toSearchParams = (query) => {
    const params = new URLSearchParams();
    query.filters.forEach((id) => params.append(PARAMS.filters, id));
    if (query.upwardYears !== DEFAULT_TREND_YEARS) params.set(PARAMS.upwardYears, String(query.upwardYears));
    if (query.downwardYears !== DEFAULT_TREND_YEARS) params.set(PARAMS.downwardYears, String(query.downwardYears));
    if (query.sort !== defaultSort) params.set(PARAMS.sort, query.sort);
    return params;
  };

  return Object.freeze({ parse, toSearchParams });
}

/**
 * Returns how many filters are in use.
 *
 * @param {Pick<TradeListQuery, "filters">} query - The filter values.
 * @returns {number} The number of active filters.
 */
export function countActiveTradeListFilters(query) {
  return query.filters.length;
}
