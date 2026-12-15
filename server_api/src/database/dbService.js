/**
 * @file The only module that talks to the database: one function per SQL query, plus transactions.
 *
 * Every query takes its values as `?` parameters. Table names carry no schema
 * prefix, so the queries run on the database the connection opened.
 */

const LISTING_COLUMNS = `t.TradeOfferID, t.ImporterId, t.ExporterID, t.ProductId, t.Amount,
  q.QueuePosition, q.CreatedAt, q.CancelledAt`;

const PROPOSAL_COLUMNS = `ProposalID, ProductID, OrderID, OfferID, ImporterID, ExporterID, Amount, Status,
  ImporterApproved, ExporterApproved, RejectedBy, CreatedAt, ExpiresAt, ResolvedAt`;

const SQL = Object.freeze({
  checkConnection: "SELECT 1",
  listCountries: "SELECT CountryID, CountryName FROM Countries ORDER BY CountryName ASC",
  listProducts: "SELECT ProductID, ProductName FROM Products ORDER BY ProductName ASC",
  listExpectedImports: `SELECT
      i.ProductID,
      p.ProductName,
      (
        SELECT AVG(y.Amount)
        FROM (
          SELECT Year, SUM(\`Amount (tonnes)\`) AS Amount
          FROM Imports
          WHERE CountryID = i.CountryID AND ProductID = i.ProductID
          GROUP BY Year
          ORDER BY Year DESC
          LIMIT 5
        ) y
      ) AS RecentAverageImport,
      COALESCE(oa.OrderedAmount, 0) AS OrderedAmount,
      COALESCE(ra.ReceivedAmount, 0) AS ReceivedAmount
    FROM Imports i
    JOIN Products p
      ON i.ProductID = p.ProductID
    LEFT JOIN (
      SELECT t.ProductId, SUM(t.Amount) AS OrderedAmount
      FROM TradeOffer t
      JOIN TradeOfferQueue q ON q.TradeOfferID = t.TradeOfferID
      WHERE t.ImporterId = ? AND q.CancelledAt IS NULL
      GROUP BY t.ProductId
    ) oa
      ON i.ProductID = oa.ProductId
    LEFT JOIN (
      SELECT ProductID, SUM(Amount) AS ReceivedAmount
      FROM TradeHistory
      WHERE ImporterID = ?
      GROUP BY ProductID
    ) ra
      ON i.ProductID = ra.ProductID
    WHERE i.CountryID = ?
    GROUP BY i.CountryID, i.ProductID, p.ProductName, oa.OrderedAmount, ra.ReceivedAmount
    HAVING AVG(i.\`Amount (tonnes)\`) > 0
    ORDER BY p.ProductName ASC`,
  listExportAvailability: `SELECT
      x.ProductID,
      x.ProductName,
      x.LatestProduction,
      LEAST(x.RecentAverageProduction, x.LatestProduction) AS RecommendedProduction
    FROM (
      SELECT
        pr.ProductID,
        p.ProductName,
        (
          SELECT SUM(\`Produced (tonnes)\`)
          FROM Production
          WHERE CountryID = pr.CountryID AND ProductID = pr.ProductID
          GROUP BY Year
          ORDER BY Year DESC
          LIMIT 1
        ) AS LatestProduction,
        (
          SELECT AVG(y.Amount)
          FROM (
            SELECT Year, SUM(\`Produced (tonnes)\`) AS Amount
            FROM Production
            WHERE CountryID = pr.CountryID AND ProductID = pr.ProductID
            GROUP BY Year
            ORDER BY Year DESC
            LIMIT 5
          ) y
        ) AS RecentAverageProduction
        FROM Production pr
        JOIN Products p
        ON pr.ProductID = p.ProductID
        WHERE pr.CountryID = ?
        GROUP BY pr.CountryID, pr.ProductID, p.ProductName
        HAVING AVG(pr.\`Produced (tonnes)\`) > 0
    ) x
    ORDER BY x.LatestProduction DESC`,
  findCountryPassword: `SELECT c.CountryID, c.CountryName, cp.PasswordHash
    FROM Countries c
    JOIN CountryPassword cp ON cp.CountryID = c.CountryID
    WHERE c.CountryID = ?`,
  updatePasswordHash: `UPDATE CountryPassword SET PasswordHash = ?
    WHERE CountryID = ? AND PasswordHash = ?`,
  listYearlyImports: `SELECT ProductID, Year, \`Amount (tonnes)\` AS Amount
    FROM Imports WHERE CountryID = ? ORDER BY ProductID, Year`,
  listYearlyProduction: `SELECT ProductID, Year, \`Produced (tonnes)\` AS Amount
    FROM Production WHERE CountryID = ? ORDER BY ProductID, Year`,
  listOfferedAmounts: `SELECT t.ProductId, SUM(t.Amount) AS OfferedAmount
    FROM TradeOffer t
    JOIN TradeOfferQueue q ON q.TradeOfferID = t.TradeOfferID
    WHERE t.ExporterID = ? AND q.CancelledAt IS NULL
    GROUP BY t.ProductId`,
  listShippedAmounts: `SELECT ProductID, SUM(Amount) AS ShippedAmount
    FROM TradeHistory WHERE ExporterID = ? GROUP BY ProductID`,
  recordTrade: `INSERT INTO TradeHistory (ImporterID, ExporterID, ProductID, Amount)
    VALUES (?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE Amount = Amount + ?`,
  nextTradeOfferId: "SELECT COALESCE(MAX(TradeOfferID), 0) + 1 AS NextID FROM TradeOffer",
  nextQueuePosition: "SELECT COALESCE(MAX(QueuePosition), 0) + 1 AS NextPosition FROM TradeOfferQueue",
  insertTradeOffer: `INSERT INTO TradeOffer (TradeOfferID, ImporterId, ExporterID, ProductId, Amount)
    VALUES (?, ?, ?, ?, ?)`,
  insertTradeOfferQueue: `INSERT INTO TradeOfferQueue (TradeOfferID, QueuePosition, CreatedAt, CancelledAt)
    VALUES (?, ?, ?, NULL)`,
  findListing: `SELECT ${LISTING_COLUMNS}
    FROM TradeOffer t JOIN TradeOfferQueue q ON q.TradeOfferID = t.TradeOfferID
    WHERE t.TradeOfferID = ?`,
  listOrders: `SELECT ${LISTING_COLUMNS}
    FROM TradeOffer t JOIN TradeOfferQueue q ON q.TradeOfferID = t.TradeOfferID
    WHERE t.ImporterId IS NOT NULL
      AND (? IS NULL OR t.ImporterId = ?)
      AND (? IS NULL OR t.ProductId = ?)
    ORDER BY t.TradeOfferID ASC`,
  listOffers: `SELECT ${LISTING_COLUMNS}
    FROM TradeOffer t JOIN TradeOfferQueue q ON q.TradeOfferID = t.TradeOfferID
    WHERE t.ExporterID IS NOT NULL
      AND (? IS NULL OR t.ExporterID = ?)
      AND (? IS NULL OR t.ProductId = ?)
    ORDER BY t.TradeOfferID ASC`,
  cancelListing: "UPDATE TradeOfferQueue SET CancelledAt = ? WHERE TradeOfferID = ?",
  updateListingAmount: "UPDATE TradeOffer SET Amount = ? WHERE TradeOfferID = ?",
  sumImportedAmount: `SELECT COALESCE(SUM(Amount), 0) AS Amount
    FROM TradeHistory WHERE ImporterID = ? AND ProductID = ?`,
  sumExportedAmount: `SELECT COALESCE(SUM(Amount), 0) AS Amount
    FROM TradeHistory WHERE ExporterID = ? AND ProductID = ?`,
  requeueListing: "UPDATE TradeOfferQueue SET QueuePosition = ? WHERE TradeOfferID = ?",
  insertProposal: `INSERT INTO TradeProposal
      (ProposalID, ProductID, OrderID, OfferID, ImporterID, ExporterID, Amount, Status,
       ImporterApproved, ExporterApproved, RejectedBy, CreatedAt, ExpiresAt, ResolvedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  findProposal: `SELECT ${PROPOSAL_COLUMNS} FROM TradeProposal WHERE ProposalID = ?`,
  listProposals: `SELECT ${PROPOSAL_COLUMNS} FROM TradeProposal
    WHERE (? IS NULL OR ImporterID = ? OR ExporterID = ?)
      AND (? IS NULL OR ProductID = ?)
      AND (? IS NULL OR Status = ?)
      AND (? IS NULL OR YEAR(CreatedAt) = ?)
    ORDER BY ProposalNumber ASC`,
  listProposalsOfListing: `SELECT ${PROPOSAL_COLUMNS} FROM TradeProposal
    WHERE OrderID = ? OR OfferID = ?
    ORDER BY ProposalNumber ASC`,
  listOverdueProposals: `SELECT ${PROPOSAL_COLUMNS} FROM TradeProposal
    WHERE Status = 'proposed' AND ExpiresAt <= ?
    ORDER BY ProposalNumber ASC`,
  deleteProposal: "DELETE FROM TradeProposal WHERE ProposalID = ? AND Status = 'proposed'",
  insertRejectedPair: "INSERT IGNORE INTO RejectedTradePair (OrderID, OfferID) VALUES (?, ?)",
  listRejectedPairs: `SELECT r.OrderID, r.OfferID
    FROM RejectedTradePair r
    JOIN TradeOffer t ON t.TradeOfferID = r.OrderID
    WHERE t.ProductId = ?`,
  updateProposal: `UPDATE TradeProposal
    SET Status = ?, ImporterApproved = ?, ExporterApproved = ?, RejectedBy = ?, ResolvedAt = ?
    WHERE ProposalID = ?`,
});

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
 * @returns {object} One async function per query.
 */
function createQueries(executor) {
  /**
   * Runs one prepared statement.
   *
   * @param {string} sql - The statement, with `?` placeholders.
   * @param {unknown[]} [values=[]] - The values for the placeholders.
   * @returns {Promise<any>} The rows of a SELECT, or the result of a change.
   */
  const run = async (sql, values = []) => {
    const [result] = await executor.execute(sql, values);
    return result;
  };

  /**
   * Runs a SELECT that returns at most one row.
   *
   * @param {string} sql - The statement.
   * @param {unknown[]} values - The values for the placeholders.
   * @returns {Promise<Record<string, any> | undefined>} The row, or undefined.
   */
  const runForOne = async (sql, values) => (await run(sql, values))[0];

  return {
    checkConnection: () => run(SQL.checkConnection),
    listCountries: () => run(SQL.listCountries),
    listProducts: () => run(SQL.listProducts),
    listExpectedImports: (countryId) => run(SQL.listExpectedImports, [countryId, countryId, countryId]),
    listExportAvailability: (countryId) => run(SQL.listExportAvailability, [countryId]),
    findCountryPassword: (countryId) => runForOne(SQL.findCountryPassword, [countryId]),
    updatePasswordHash: async (countryId, checkedHash, newHash) =>
      (await run(SQL.updatePasswordHash, [newHash, countryId, checkedHash])).affectedRows === 1,
    listYearlyImports: (countryId) => run(SQL.listYearlyImports, [countryId]),
    listYearlyProduction: (countryId) => run(SQL.listYearlyProduction, [countryId]),
    listOfferedAmounts: (countryId) => run(SQL.listOfferedAmounts, [countryId]),
    listShippedAmounts: (countryId) => run(SQL.listShippedAmounts, [countryId]),
    recordTrade: ({ importerId, exporterId, productId, amount }) =>
      run(SQL.recordTrade, [importerId, exporterId, productId, amount, amount]),
    nextTradeOfferId: async () => (await runForOne(SQL.nextTradeOfferId, [])).NextID,
    nextQueuePosition: async () => (await runForOne(SQL.nextQueuePosition, [])).NextPosition,
    insertTradeOffer: ({ id, kind, userId, productId, amount }) =>
      run(SQL.insertTradeOffer, [
        id,
        kind === "order" ? userId : null,
        kind === "offer" ? userId : null,
        productId,
        amount,
      ]),
    insertTradeOfferQueue: ({ id, queuePosition, createdAt }) =>
      run(SQL.insertTradeOfferQueue, [id, queuePosition, createdAt]),
    findListing: async (listingId) => {
      const row = await runForOne(SQL.findListing, [listingId]);
      return row === undefined ? undefined : rowToListing(row);
    },
    listOrders: async ({ userId, productId } = {}) =>
      (await run(SQL.listOrders, [toFilter(userId), toFilter(userId), toFilter(productId), toFilter(productId)])).map(
        rowToListing,
      ),
    listOffers: async ({ userId, productId } = {}) =>
      (await run(SQL.listOffers, [toFilter(userId), toFilter(userId), toFilter(productId), toFilter(productId)])).map(
        rowToListing,
      ),
    cancelListing: (listingId, cancelledAt) => run(SQL.cancelListing, [cancelledAt, listingId]),
    updateListingAmount: (listingId, amount) => run(SQL.updateListingAmount, [amount, listingId]),
    sumImportedAmount: async (userId, productId) =>
      Number((await runForOne(SQL.sumImportedAmount, [userId, productId])).Amount),
    sumExportedAmount: async (userId, productId) =>
      Number((await runForOne(SQL.sumExportedAmount, [userId, productId])).Amount),
    deleteProposal: async (dealId) => (await run(SQL.deleteProposal, [dealId])).affectedRows === 1,
    insertRejectedPair: (orderId, offerId) => run(SQL.insertRejectedPair, [orderId, offerId]),
    listRejectedPairs: async (productId) =>
      (await run(SQL.listRejectedPairs, [productId])).map((row) => ({
        orderId: toId(row.OrderID),
        offerId: toId(row.OfferID),
      })),
    requeueListing: (listingId, queuePosition) => run(SQL.requeueListing, [queuePosition, listingId]),
    insertProposal: (deal) =>
      run(SQL.insertProposal, [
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
      const row = await runForOne(SQL.findProposal, [dealId]);
      return row === undefined ? undefined : rowToDeal(row);
    },
    listProposals: async ({ userId, productId, status, year } = {}) =>
      (
        await run(SQL.listProposals, [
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
      (await run(SQL.listProposalsOfListing, [listingId, listingId])).map(rowToDeal),
    listOverdueProposals: async (now) => (await run(SQL.listOverdueProposals, [now])).map(rowToDeal),
    updateProposal: (deal) =>
      run(SQL.updateProposal, [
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
 * @param {(db: DbService) => Promise<T>} work - The work; it gets a service bound to the transaction.
 * @returns {Promise<T>} What the work returned, after COMMIT.
 * @throws {unknown} What the work threw, after ROLLBACK.
 * @template T
 */
async function runInNewTransaction(pool, work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(createConnectionDbService(connection));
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
 * @param {import("mysql2/promise").PoolConnection} connection - The connection, inside a transaction.
 * @param {(db: DbService) => Promise<T>} work - The work.
 * @returns {Promise<T>} What the work returned.
 * @throws {unknown} What the work threw, after rolling back to the savepoint.
 * @template T
 */
async function runInSavepoint(connection, work) {
  await connection.query("SAVEPOINT nested_work");
  try {
    const result = await work(createConnectionDbService(connection));
    await connection.query("RELEASE SAVEPOINT nested_work");
    return result;
  } catch (error) {
    await connection.query("ROLLBACK TO SAVEPOINT nested_work");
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
 * @returns {DbService} The service.
 */
export function createConnectionDbService(connection) {
  return {
    ...createQueries(connection),
    transaction: (work) => runInSavepoint(connection, work),
  };
}

/**
 * Creates the service on a connection pool.
 *
 * @param {import("mysql2/promise").Pool} pool - The pool from createConnectionPool.
 * @returns {DbService} The service.
 */
export function createDbService(pool) {
  return {
    ...createQueries(pool),
    transaction: (work) => runInNewTransaction(pool, work),
  };
}
