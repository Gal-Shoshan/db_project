/**
 * @file HTTP routes for placing, reading and cancelling import orders or export offers.
 */

import { Router } from "express";
import { parseListingFilter, parseListingRequest } from "../schemas/requestSchemas.js";

const HTTP_CREATED = 201;

/**
 * Builds the routes of one kind of listing: the orders or the offers.
 *
 * @param {import("../services/matcherService.js").MatcherService} service - The matcher's use cases.
 * @param {"order" | "offer"} kind - Kind of listing the routes serve.
 * @returns {import("express").Router} The router to mount at the listing's path.
 */
export function createListingRouter(service, kind) {
  const router = Router();
  router.post("/", (request, response) => {
    const listing = service.placeListing(kind, parseListingRequest(request.body));
    response.status(HTTP_CREATED).json(listing);
  });
  router.get("/", (request, response) => {
    response.json(service.listListings(kind, parseListingFilter(request.query)));
  });
  router.get("/:id", (request, response) => {
    response.json(service.getListing(kind, request.params.id));
  });
  router.delete("/:id", (request, response) => {
    response.json(service.cancelListing(kind, request.params.id));
  });
  return router;
}
