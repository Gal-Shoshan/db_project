/**
 * @file Gives each test a DB service inside a transaction that is rolled back afterwards, so tests leave the database as they found it.
 *
 * The tests need the MySQL server from compose.yaml and the settings in
 * server_api/.env. Without DB_HOST they are skipped.
 */

import { loadDatabaseConfig } from "../config.js";
import { createConnectionPool } from "../database/connection.js";
import { createConnectionDbService, loadQueries } from "../database/dbService.js";

const EMPTY_MATCHER_TABLES_STATEMENTS = Object.freeze([
  "DELETE FROM RejectedTradePair",
  "DELETE FROM TradeProposal",
  "DELETE FROM TradeOfferQueue",
  "DELETE FROM TradeOffer",
  "DELETE FROM TradeHistory",
]);

/**
 * Why the database tests are skipped, or false when they run.
 *
 * @type {string | false}
 */
export const DATABASE_SKIP_REASON = process.env.DB_HOST
  ? false
  : "DB_HOST is not set; start the database with docker compose and create server_api/.env from .env.example.";

/**
 * A DB service for one test and the way to undo its changes.
 *
 * @typedef {object} TestDatabase
 * @property {import("../database/dbService.js").DbService} db - Service bound to the test's transaction.
 * @property {() => Promise<void>} rollback - Undoes every change and returns the connection.
 */

/**
 * Opens test transactions on one connection pool.
 */
export class TestDatabasePool {
  #queries = loadQueries();
  #pool = createConnectionPool(loadDatabaseConfig());

  /**
   * Opens a transaction in which the matcher's tables look empty.
   *
   * The rows of the matcher's tables are deleted inside the transaction, so
   * the rollback brings them back.
   *
   * @returns {Promise<TestDatabase>} The service and its rollback.
   */
  async open() {
    const connection = await this.#pool.getConnection();
    await connection.beginTransaction();
    for (const statement of EMPTY_MATCHER_TABLES_STATEMENTS) {
      await connection.query(statement);
    }
    return {
      db: createConnectionDbService(connection, this.#queries),
      rollback: async () => {
        await connection.rollback();
        connection.release();
      },
    };
  }

  /**
   * Closes every connection of the pool.
   *
   * @returns {Promise<void>}
   */
  async close() {
    await this.#pool.end();
  }
}
