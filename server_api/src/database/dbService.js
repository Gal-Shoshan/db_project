/**
 * @file The only module that talks to the database: one function per SQL query, plus transactions.
 *
 * The SQL lives in queries.sql, next to this file. The server reads it once
 * at startup with loadQueries, and each function runs its query by name.
 * Every query takes its values as `?` parameters. Table names carry no schema
 * prefix, so the queries run on the database the connection opened.
 */

import { fileURLToPath } from "node:url";
import { QueryFileError, readQueryFile } from "./queryFile.js";

const QUERY_FILE_PATH = fileURLToPath(new URL("queries.sql", import.meta.url));

const QUERY_NAMES = Object.freeze([
  "findCountryPassword",
  "updatePasswordHash",
  "listCountries",
  "listProducts",
  "listExpectedImports",
  "listYearlyImports",
  "listExportAvailability",
  "listYearlyProduction",
  "listOfferedAmounts",
  "listShippedAmounts",
  "nextTradeOfferId",
  "nextQueuePosition",
  "insertTradeOffer",
  "insertTradeOfferQueue",
  "findListing",
  "listOrders",
  "listOffers",
  "sumImportedAmount",
  "sumExportedAmount",
  "updateListingAmount",
  "cancelListing",
  "requeueListing",
  "insertProposal",
  "findProposal",
  "listProposals",
  "listProposalsOfListing",
  "listOverdueProposals",
  "updateProposal",
  "recordTrade",
  "insertRejectedPair",
  "deleteProposal",
  "listRejectedPairs",
  "checkConnection",
  "createSavepoint",
  "releaseSavepoint",
  "rollbackToSavepoint",
]);

/**
 * The SQL of every query the service runs, by name.
 *
 * @typedef {Readonly<Record<string, string>>} Queries
 */

/**
 * Reads the queries the service runs from the query file.
 *
 * @param {string} [filePath=QUERY_FILE_PATH] - The query file; queries.sql next to this module by default.
 * @returns {Queries} The SQL of every query the service runs, by name.
 * @throws {QueryFileError} If the file is missing, breaks the file's rules, or lacks a query the service runs.
 */
export function loadQueries(filePath = QUERY_FILE_PATH) {
  const queries = readQueryFile(filePath);
  const missingNames = QUERY_NAMES.filter((name) => !queries.has(name));
  if (missingNames.length > 0) {
    throw new QueryFileError(
      `The query file ${filePath} has no query named ${missingNames.join(", ")}, which the DB service runs.`,
    );
  }
  return Object.freeze(Object.fromEntries(QUERY_NAMES.map((name) => [name, queries.get(name)])));
}

/**
 * Something that runs a prepared statement: the pool, or one connection inside a transaction.
 *
 * @typedef {import("mysql2/promise").Pool | import("mysql2/promise").PoolConnection} Executor
 */

/**
 * Fields the listed orders or offers must match; an undefined field matches all.
 *
 * @typedef {object} ListingQuery
 * @property {string} [userId] - Country that placed the listing.
 * @property {string} [productId] - Product of the listing.
 */

/**
 * Fields the listed proposals must match; an undefined field matches all.
 *
 * @typedef {object} ProposalQuery
 * @property {string} [userId] - Importer or exporter of the proposal.
 * @property {string} [productId] - Product of the proposal.
 * @property {string} [status] - State of the proposal.
 * @property {number} [year] - Calendar year, in UTC, in which the proposal was made.
 */

/**
 * Turns a whole-number column into an id string, keeping NULL.
 *
 * @param {number | null} value - The column value.
 * @returns {string | null} The id, or null.
 */
const toId = (value) => (value === null ? null : String(value));

/**
 * Turns a missing filter into the NULL that switches the filter off.
 *
 * @param {unknown} value - The filter value, or undefined.
 * @returns {unknown} The value, or null for undefined.
 */
const toFilter = (value) => value ?? null;

/**
 * Turns a TradeOffer row joined with its queue row into a listing.
 *
 * @param {Record<string, any>} row - The row.
 * @returns {import("../models/listing.js").Listing} The listing.
 */
function rowToListing(row) {
  const isOrder = row.ImporterId !== null;
  return {
    id: toId(row.TradeOfferID),
    kind: isOrder ? "order" : "offer",
    userId: toId(isOrder ? row.ImporterId : row.ExporterID),
    productId: toId(row.ProductId),
    amount: row.Amount,
    queuePosition: row.QueuePosition,
    createdAt: row.CreatedAt,
    cancelledAt: row.CancelledAt,
  };
}

/**
 * Turns a TradeProposal row into a deal.
 *
 * @param {Record<string, any>} row - The row.
 * @returns {import("../models/deal.js").Deal} The deal.
 */
function rowToDeal(row) {
  return {
    id: row.ProposalID,
    productId: toId(row.ProductID),
    orderId: toId(row.OrderID),
    offerId: toId(row.OfferID),
    importerId: toId(row.ImporterID),
    exporterId: toId(row.ExporterID),
    amount: row.Amount,
    status: row.Status,
    importerApproved: Boolean(row.ImporterApproved),
    exporterApproved: Boolean(row.ExporterApproved),
    rejectedBy: toId(row.RejectedBy),
    createdAt: row.CreatedAt,
    expiresAt: row.ExpiresAt,
    resolvedAt: row.ResolvedAt,
  };
}

/**
 * Builds the query functions on top of one executor.
 *
 * @param {Executor} executor - Runs the statements.
 * @param {Queries} queries - The SQL of every query, from loadQueries.
 * @returns {object} One async function per query.
 */
function createQueries(executor, queries) {
  /**
   * Runs one query from queries.sql as a prepared statement.
   *
   * @param {string} queryName - The query's name in queries.sql.
   * @param {unknown[]} [values=[]] - The values for its `?` placeholders.
   * @returns {Promise<any>} The rows of a SELECT, or the result of a change.
   */
  const run = async (queryName, values = []) => {
    const [result] = await executor.execute(queries[queryName], values);
    return result;
  };

  /**
   * Runs a SELECT from queries.sql that returns at most one row.
   *
   * @param {string} queryName - The query's name in queries.sql.
   * @param {unknown[]} values - The values for its `?` placeholders.
   * @returns {Promise<Record<string, any> | undefined>} The row, or undefined.
   */
  const runForOne = async (queryName, values) => (await run(queryName, values))[0];

  return {
    checkConnection: () => run("checkConnection"),
    listCountries: () => run("listCountries"),
    listProducts: () => run("listProducts"),
    listExpectedImports: (countryId) => run("listExpectedImports", [countryId, countryId, countryId]),
    listExportAvailability: (countryId) => run("listExportAvailability", [countryId]),
    findCountryPassword: (countryId) => runForOne("findCountryPassword", [countryId]),
    updatePasswordHash: async (countryId, checkedHash, newHash) =>
      (await run("updatePasswordHash", [newHash, countryId, checkedHash])).affectedRows === 1,
    listYearlyImports: (countryId) => run("listYearlyImports", [countryId]),
    listYearlyProduction: (countryId) => run("listYearlyProduction", [countryId]),
    listOfferedAmounts: (countryId) => run("listOfferedAmounts", [countryId]),
    listShippedAmounts: (countryId) => run("listShippedAmounts", [countryId]),
    recordTrade: ({ importerId, exporterId, productId, amount }) =>
      run("recordTrade", [importerId, exporterId, productId, amount, amount]),
    nextTradeOfferId: async () => (await runForOne("nextTradeOfferId", [])).NextID,
    nextQueuePosition: async () => (await runForOne("nextQueuePosition", [])).NextPosition,
    insertTradeOffer: ({ id, kind, userId, productId, amount }) =>
      run("insertTradeOffer", [
        id,
        kind === "order" ? userId : null,
        kind === "offer" ? userId : null,
        productId,
        amount,
      ]),
    insertTradeOfferQueue: ({ id, queuePosition, createdAt }) =>
      run("insertTradeOfferQueue", [id, queuePosition, createdAt]),
    findListing: async (listingId) => {
      const row = await runForOne("findListing", [listingId]);
      return row === undefined ? undefined : rowToListing(row);
    },
    listOrders: async ({ userId, productId } = {}) =>
      (await run("listOrders", [toFilter(userId), toFilter(userId), toFilter(productId), toFilter(productId)])).map(
        rowToListing,
      ),
    listOffers: async ({ userId, productId } = {}) =>
      (await run("listOffers", [toFilter(userId), toFilter(userId), toFilter(productId), toFilter(productId)])).map(
        rowToListing,
      ),
    cancelListing: (listingId, cancelledAt) => run("cancelListing", [cancelledAt, listingId]),
    updateListingAmount: (listingId, amount) => run("updateListingAmount", [amount, listingId]),
    sumImportedAmount: async (userId, productId) =>
      Number((await runForOne("sumImportedAmount", [userId, productId])).Amount),
    sumExportedAmount: async (userId, productId) =>
      Number((await runForOne("sumExportedAmount", [userId, productId])).Amount),
    deleteProposal: async (dealId) => (await run("deleteProposal", [dealId])).affectedRows === 1,
    insertRejectedPair: (orderId, offerId) => run("insertRejectedPair", [orderId, offerId]),
    listRejectedPairs: async (productId) =>
      (await run("listRejectedPairs", [productId])).map((row) => ({
        orderId: toId(row.OrderID),
        offerId: toId(row.OfferID),
      })),
    requeueListing: (listingId, queuePosition) => run("requeueListing", [queuePosition, listingId]),
    insertProposal: (deal) =>
      run("insertProposal", [
        deal.id,
        deal.productId,
        deal.orderId,
        deal.offerId,
        deal.importerId,
        deal.exporterId,
        deal.amount,
        deal.status,
        deal.importerApproved,
        deal.exporterApproved,
        deal.rejectedBy,
        deal.createdAt,
        deal.expiresAt,
        deal.resolvedAt,
      ]),
    findProposal: async (dealId) => {
      const row = await runForOne("findProposal", [dealId]);
      return row === undefined ? undefined : rowToDeal(row);
    },
    listProposals: async ({ userId, productId, status, year } = {}) =>
      (
        await run("listProposals", [
          toFilter(userId),
          toFilter(userId),
          toFilter(userId),
          toFilter(productId),
          toFilter(productId),
          toFilter(status),
          toFilter(status),
          toFilter(year),
          toFilter(year),
        ])
      ).map(rowToDeal),
    listProposalsOfListing: async (listingId) =>
      (await run("listProposalsOfListing", [listingId, listingId])).map(rowToDeal),
    listOverdueProposals: async (now) => (await run("listOverdueProposals", [now])).map(rowToDeal),
    updateProposal: (deal) =>
      run("updateProposal", [
        deal.status,
        deal.importerApproved,
        deal.exporterApproved,
        deal.rejectedBy,
        deal.resolvedAt,
        deal.id,
      ]),
  };
}

/**
 * Runs work inside a new transaction on a connection taken from the pool.
 *
 * @param {import("mysql2/promise").Pool} pool - The pool.
 * @param {Queries} queries - The SQL of every query, from loadQueries.
 * @param {(db: DbService) => Promise<T>} work - The work; it gets a service bound to the transaction.
 * @returns {Promise<T>} What the work returned, after COMMIT.
 * @throws {unknown} What the work threw, after ROLLBACK.
 * @template T
 */
async function runInNewTransaction(pool, queries, work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(createConnectionDbService(connection, queries));
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Runs work inside a savepoint of the transaction already open on a connection.
 *
 * The savepoint statements are plain statements rather than prepared ones,
 * so they are sent with `query` instead of `execute`.
 *
 * @param {import("mysql2/promise").PoolConnection} connection - The connection, inside a transaction.
 * @param {Queries} queries - The SQL of every query, from loadQueries.
 * @param {(db: DbService) => Promise<T>} work - The work.
 * @returns {Promise<T>} What the work returned.
 * @throws {unknown} What the work threw, after rolling back to the savepoint.
 * @template T
 */
async function runInSavepoint(connection, queries, work) {
  await connection.query(queries.createSavepoint);
  try {
    const result = await work(createConnectionDbService(connection, queries));
    await connection.query(queries.releaseSavepoint);
    return result;
  } catch (error) {
    await connection.query(queries.rollbackToSavepoint);
    throw error;
  }
}

/**
 * The database service: every query function, and `transaction` to run several in one transaction.
 *
 * @typedef {ReturnType<typeof createQueries> & {transaction: <T>(work: (db: DbService) => Promise<T>) => Promise<T>}} DbService
 */

/**
 * Creates the service bound to one connection that is already inside a transaction.
 *
 * Its `transaction` opens a savepoint, so the tests can wrap a whole test in
 * a transaction that they roll back at the end.
 *
 * @param {import("mysql2/promise").PoolConnection} connection - The connection.
 * @param {Queries} queries - The SQL of every query, from loadQueries.
 * @returns {DbService} The service.
 */
export function createConnectionDbService(connection, queries) {
  return {
    ...createQueries(connection, queries),
    transaction: (work) => runInSavepoint(connection, queries, work),
  };
}

/**
 * Creates the service on a connection pool.
 *
 * @param {import("mysql2/promise").Pool} pool - The pool from createConnectionPool.
 * @param {Queries} queries - The SQL of every query, from loadQueries.
 * @returns {DbService} The service.
 */
export function createDbService(pool, queries) {
  return {
    ...createQueries(pool, queries),
    transaction: (work) => runInNewTransaction(pool, queries, work),
  };
}
