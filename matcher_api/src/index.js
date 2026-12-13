/**
 * @file Starts the matcher server: reads the settings, wires the parts together and listens.
 */

import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { TradeStore } from "./repositories/tradeStore.js";
import { MatcherService } from "./services/matcherService.js";

const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"];

/**
 * Starts the server and the regular check that expires overdue deals.
 *
 * @returns {void}
 * @throws {RangeError} If an environment variable holds an invalid setting.
 */
function main() {
  const config = loadConfig();
  const service = new MatcherService({
    store: new TradeStore(),
    now: () => new Date(),
    dealApprovalTimeoutMs: config.dealApprovalTimeoutMs,
  });
  const server = createApp(service).listen(config.port, () => {
    console.log(`Matcher server listening on port ${config.port}.`);
  });
  const expiryTimer = setInterval(() => service.expireOverdueDeals(), config.expiryCheckIntervalMs);
  for (const signal of SHUTDOWN_SIGNALS) {
    process.once(signal, () => {
      clearInterval(expiryTimer);
      server.close();
    });
  }
}

main();
