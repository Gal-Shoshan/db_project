/**
 * @file HTTP routes for reading the signed-in country's deals and for approving or rejecting them.
 */

import { Router } from "express";
import { requireOwnCountry, requireSession } from "../middleware/session.js";
import { parseDealAnswer, parseDealFilter } from "../schemas/requestSchemas.js";

/**
 * Builds the deal routes; every route needs a session and acts for its country.
 *
 * @param {import("../services/matcherService.js").MatcherService} service - The matcher's use cases.
 * @returns {import("express").Router} The router to mount at the deals path.
 */
export function createDealRouter(service) {
  const router = Router();
  router.use(requireSession);
  router.get("/", async (request, response) => {
    const filter = parseDealFilter(request.query);
    response.json(await service.listDeals({ ...filter, userId: requireOwnCountry(request, filter.userId) }));
  });
  router.get("/:id", async (request, response) => {
    response.json(await service.getDealOfParty(request.params.id, requireOwnCountry(request)));
  });
  router.post("/:id/approve", async (request, response) => {
    const userId = requireOwnCountry(request, parseDealAnswer(request.body));
    response.json(await service.approveDeal(request.params.id, userId));
  });
  router.post("/:id/reject", async (request, response) => {
    const userId = requireOwnCountry(request, parseDealAnswer(request.body));
    response.json(await service.rejectDeal(request.params.id, userId));
  });
  return router;
}
