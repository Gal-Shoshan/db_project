/**
 * @file Read-only data for the web app's screens: countries, products, expected imports and export availability.
 *
 * Amounts in the database are tonnes with decimals. The screens and the
 * matcher work in whole tonnes, so recommended and available amounts are
 * rounded up (any amount above zero is at least 1) and yearly amounts are
 * rounded to the nearest tonne. Recent averages cover each product's five
 * latest years in the data, or all of its years when it has fewer.
 */

/**
 * A row of yearly amounts from the database.
 *
 * @typedef {object} YearlyAmountRow
 * @property {number} ProductID - Product of the row.
 * @property {number} Year - Calendar year.
 * @property {number} Amount - Tonnes in that year.
 */

/**
 * Builds, for each product, its yearly amounts from the earliest to the latest year in the rows.
 *
 * @param {ReadonlyArray<YearlyAmountRow>} rows - The country's yearly rows.
 * @returns {Map<number, number[]>} Whole tonnes per year, oldest first, 0 for a year without a row.
 */
function buildYearlyHistories(rows) {
  if (rows.length === 0) {
    return new Map();
  }
  const years = rows.map((row) => row.Year);
  const firstYear = Math.min(...years);
  const yearCount = Math.max(...years) - firstYear + 1;
  const histories = new Map();
  for (const row of rows) {
    if (!histories.has(row.ProductID)) {
      histories.set(row.ProductID, Array.from({ length: yearCount }, () => 0));
    }
    histories.get(row.ProductID)[row.Year - firstYear] = Math.round(row.Amount);
  }
  return histories;
}

/**
 * Turns rows with a product id and a sum into a lookup.
 *
 * @param {ReadonlyArray<Record<string, number>>} rows - The rows.
 * @param {string} productColumn - Column that holds the product id.
 * @param {string} amountColumn - Column that holds the amount.
 * @returns {Map<number, number>} The amount of each product.
 */
function toAmountByProduct(rows, productColumn, amountColumn) {
  return new Map(rows.map((row) => [row[productColumn], row[amountColumn]]));
}

/**
 * Returns the whole tonnes a screen shows for a target amount.
 *
 * @param {number | null} tonnes - The amount from the database; null when the product has no rows.
 * @returns {number} The tonnes rounded up, 0 for null.
 */
const toTargetTonnes = (tonnes) => Math.ceil(tonnes ?? 0);

/**
 * Reads the screens' data through the DB service.
 */
export class TradeDataService {
  #db;

  /**
   * Creates the service.
   *
   * @param {import("../database/dbService.js").DbService} db - The database service.
   */
  constructor(db) {
    this.#db = db;
  }

  /**
   * Lists the countries a user can sign in as.
   *
   * @returns {Promise<Array<{id: string, name: string}>>} The countries, by name.
   */
  async listCountries() {
    const rows = await this.#db.listCountries();
    return rows.map((row) => ({ id: String(row.CountryID), name: row.CountryName }));
  }

  /**
   * Lists every product.
   *
   * @returns {Promise<Array<{id: string, name: string}>>} The products, by name.
   */
  async listProducts() {
    const rows = await this.#db.listProducts();
    return rows.map((row) => ({ id: String(row.ProductID), name: row.ProductName }));
  }

  /**
   * Lists what a country imports: the average of its five latest years as the recommended amount, what it ordered and received, and its yearly history.
   *
   * @param {string} countryId - The country.
   * @returns {Promise<Array<object>>} One expected import per product the country imported, by product name.
   */
  async listExpectedImports(countryId) {
    const rows = await this.#db.listExpectedImports(countryId);
    const histories = buildYearlyHistories(await this.#db.listYearlyImports(countryId));
    return rows.map((row) => ({
      id: String(row.ProductID),
      productId: String(row.ProductID),
      productName: row.ProductName,
      recommendedAmount: toTargetTonnes(row.RecentAverageImport),
      orderedAmount: row.OrderedAmount,
      receivedAmount: row.ReceivedAmount,
      yearlyImports: histories.get(row.ProductID) ?? [],
    }));
  }

  /**
   * Lists what a country can export: its latest year's production as the available amount, the average of its five latest years, capped at the available amount, as the recommended amount, what it offered, what was ordered from it, and its yearly history.
   *
   * @param {string} countryId - The country.
   * @returns {Promise<Array<object>>} One entry per product the country produced, largest available amount first.
   */
  async listExportAvailability(countryId) {
    const rows = await this.#db.listExportAvailability(countryId);
    const histories = buildYearlyHistories(await this.#db.listYearlyProduction(countryId));
    const offeredByProduct = toAmountByProduct(await this.#db.listOfferedAmounts(countryId), "ProductId", "OfferedAmount");
    const shippedByProduct = toAmountByProduct(await this.#db.listShippedAmounts(countryId), "ProductID", "ShippedAmount");
    return rows.map((row) => ({
      id: String(row.ProductID),
      productId: String(row.ProductID),
      productName: row.ProductName,
      availableAmount: toTargetTonnes(row.LatestProduction),
      recommendedAmount: toTargetTonnes(row.RecommendedProduction),
      offeredAmount: offeredByProduct.get(row.ProductID) ?? 0,
      orderedAmount: shippedByProduct.get(row.ProductID) ?? 0,
      yearlyExports: histories.get(row.ProductID) ?? [],
    }));
  }
}
