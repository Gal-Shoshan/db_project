/**
 * @file HTTP routes for placing, reading and cancelling the signed-in country's import orders or export offers, and for setting its total of one product.
 */

import { Router } from "express";
import { requireOwnCountry, requireSession } from "../middleware/session.js";
import { parseListingFilter, parseListingRequest, parseListingTotalRequest } from "../schemas/requestSchemas.js";

const HTTP_CREATED = 201;

/**
 * Builds the routes of one kind of listing: the orders or the offers.
 *
 * Every route needs a session and acts for its country. A userId the
 * request names must be that country.
 *
 * @param {import("../services/matcherService.js").MatcherService} service - The matcher's use cases.
 * @param {"order" | "offer"} kind - Kind of listing the routes serve.
 * @returns {import("express").Router} The router to mount at the listing's path.
 */
export function createListingRouter(service, kind) {
  const router = Router();
  router.use(requireSession);
  router.post("/", async (request, response) => {
    const listingRequest = parseListingRequest(request.body);
    const userId = requireOwnCountry(request, listingRequest.userId);
    const listing = await service.placeListing(kind, { ...listingRequest, userId });
    response.status(HTTP_CREATED).json(listing);
  });
  router.get("/", async (request, response) => {
    const filter = parseListingFilter(request.query);
    response.json(await service.listListings(kind, { ...filter, userId: requireOwnCountry(request, filter.userId) }));
  });
  router.put("/total", async (request, response) => {
    const totalRequest = parseListingTotalRequest(request.body);
    const userId = requireOwnCountry(request, totalRequest.userId);
    response.json(await service.setListingTotal(kind, { ...totalRequest, userId }));
  });
  router.get("/:id", async (request, response) => {
    const listing = await service.getListing(kind, request.params.id);
    requireOwnCountry(request, listing.userId);
    response.json(listing);
  });
  router.delete("/:id", async (request, response) => {
    response.json(await service.cancelListing(kind, request.params.id, requireOwnCountry(request)));
  });
  return router;
}
