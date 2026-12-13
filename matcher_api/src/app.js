/**
 * @file Builds the Express application: JSON parsing, the routes and the error handlers.
 */

import express from "express";
import { handleError, handleUnknownRoute } from "./middleware/errorHandlers.js";
import { LISTING_KINDS } from "./models/listing.js";
import { createDealRouter } from "./routes/dealRoutes.js";
import { createListingRouter } from "./routes/listingRoutes.js";

/**
 * Builds the application around a matcher service.
 *
 * @param {import("./services/matcherService.js").MatcherService} service - The matcher's use cases.
 * @returns {import("express").Express} The application, not yet listening.
 */
export function createApp(service) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json());
  app.get("/health", (request, response) => {
    response.json({ status: "ok" });
  });
  app.use("/orders", createListingRouter(service, LISTING_KINDS.ORDER));
  app.use("/offers", createListingRouter(service, LISTING_KINDS.OFFER));
  app.use("/deals", createDealRouter(service));
  app.use(handleUnknownRoute);
  app.use(handleError);
  return app;
}
