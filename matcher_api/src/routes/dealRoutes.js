/**
 * @file HTTP routes for reading deals and for approving or rejecting them.
 */

import { Router } from "express";
import { parseDealAnswer, parseDealFilter } from "../schemas/requestSchemas.js";

/**
 * Builds the deal routes.
 *
 * @param {import("../services/matcherService.js").MatcherService} service - The matcher's use cases.
 * @returns {import("express").Router} The router to mount at the deals path.
 */
export function createDealRouter(service) {
  const router = Router();
  router.get("/", (request, response) => {
    response.json(service.listDeals(parseDealFilter(request.query)));
  });
  router.get("/:id", (request, response) => {
    response.json(service.getDeal(request.params.id));
  });
  router.post("/:id/approve", (request, response) => {
    response.json(service.approveDeal(request.params.id, parseDealAnswer(request.body)));
  });
  router.post("/:id/reject", (request, response) => {
    response.json(service.rejectDeal(request.params.id, parseDealAnswer(request.body)));
  });
  return router;
}
