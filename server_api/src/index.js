/**
 * @file Starts the server: reads the settings, connects to the database, wires the parts together and listens.
 */

import { createApp } from "./app.js";
import { loadConfig, loadDatabaseConfig, loadSessionConfig } from "./config.js";
import { createConnectionPool } from "./database/connection.js";
import { createDbService, loadQueries } from "./database/dbService.js";
import { AccountService } from "./services/accountService.js";
import { MatcherService } from "./services/matcherService.js";
import { SessionTokens } from "./services/sessionTokens.js";
import { TradeDataService } from "./services/tradeDataService.js";

const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"];

/**
 * Runs the regular check that expires overdue deals, logging a failed run instead of stopping the server.
 *
 * @param {MatcherService} matcher - The matcher.
 * @returns {Promise<void>}
 */
async function expireOverdueDeals(matcher) {
  try {
    await matcher.expireOverdueDeals();
  } catch (error) {
    console.error("Could not expire overdue deals.", error);
  }
}

/**
 * Starts the server and the regular check that expires overdue deals.
 *
 * @returns {Promise<void>}
 * @throws {RangeError} If an environment variable is missing or holds an invalid setting.
 * @throws {import("./database/queryFile.js").QueryFileError} If queries.sql is missing, breaks its rules or lacks a query.
 * @throws {Error} If the database cannot be reached.
 */
async function main() {
  const config = loadConfig();
  const sessions = new SessionTokens({ ...loadSessionConfig(), now: () => new Date() });
  const queries = loadQueries();
  const pool = createConnectionPool(loadDatabaseConfig());
  const db = createDbService(pool, queries);
  await db.checkConnection();
  const matcher = new MatcherService({ db, now: () => new Date(), dealApprovalTimeoutMs: config.dealApprovalTimeoutMs });
  const services = { matcher, accounts: new AccountService(db), tradeData: new TradeDataService(db), sessions };
  const server = createApp(services).listen(config.port, () => {
    console.log(`Server listening on port ${config.port}.`);
  });
  const expiryTimer = setInterval(() => expireOverdueDeals(matcher), config.expiryCheckIntervalMs);
  for (const signal of SHUTDOWN_SIGNALS) {
    process.once(signal, () => {
      clearInterval(expiryTimer);
      server.close(() => pool.end());
    });
  }
}

main().catch((error) => {
  console.error(`The server could not start: ${error.message}`);
  process.exitCode = 1;
});
