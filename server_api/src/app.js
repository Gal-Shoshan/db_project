/**
 * @file Builds the Express application: JSON parsing, the session token, the routes and the error handlers.
 */

import express from "express";
import { handleError, handleUnknownRoute } from "./middleware/errorHandlers.js";
import { createSessionReader } from "./middleware/session.js";
import { createAccountRouter } from "./routes/accountRoutes.js";
import { LISTING_KINDS } from "./models/listing.js";
import { createCountryRouter } from "./routes/countryRoutes.js";
import { createDealRouter } from "./routes/dealRoutes.js";
import { createListingRouter } from "./routes/listingRoutes.js";
import { createProductRouter } from "./routes/productRoutes.js";
import { createSessionRouter } from "./routes/sessionRoutes.js";

const TRUSTED_PROXIES = "loopback, uniquelocal";

/**
 * The services the routes call.
 *
 * @typedef {object} AppServices
 * @property {import("./services/matcherService.js").MatcherService} matcher - The matcher's use cases.
 * @property {import("./services/accountService.js").AccountService} accounts - Checks and changes the countries' passwords.
 * @property {import("./services/tradeDataService.js").TradeDataService} tradeData - The screens' data.
 * @property {import("./services/sessionTokens.js").SessionTokens} sessions - Issues and checks the session tokens.
 */

/**
 * Builds the application around its services.
 *
 * Every request after the health check has its session token read and, when
 * it is valid, renewed. The proxies on the local and private networks (Vite
 * and nginx) are trusted, so a request that reached them over HTTPS counts as
 * secure and gets a Secure cookie.
 *
 * @param {AppServices} services - The matcher, the accounts, the screens' data and the session tokens.
 * @returns {import("express").Express} The application, not yet listening.
 */
export function createApp({ matcher, accounts, tradeData, sessions }) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", TRUSTED_PROXIES);
  app.use(express.json());
  app.get("/health", (request, response) => {
    response.json({ status: "ok" });
  });
  app.use(createSessionReader(sessions));
  app.use(createSessionRouter(accounts, sessions));
  app.use(createAccountRouter(accounts));
  app.use("/countries", createCountryRouter(tradeData));
  app.use("/products", createProductRouter(tradeData));
  app.use("/orders", createListingRouter(matcher, LISTING_KINDS.ORDER));
  app.use("/offers", createListingRouter(matcher, LISTING_KINDS.OFFER));
  app.use("/deals", createDealRouter(matcher));
  app.use(handleUnknownRoute);
  app.use(handleError);
  return app;
}
