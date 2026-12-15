/**
 * @file HTTP route that lists the products to a signed-in country.
 */

import { Router } from "express";
import { requireSession } from "../middleware/session.js";

/**
 * Builds the product routes.
 *
 * @param {import("../services/tradeDataService.js").TradeDataService} tradeData - The screens' data.
 * @returns {import("express").Router} The router to mount at the products path.
 */
export function createProductRouter(tradeData) {
  const router = Router();
  router.get("/", requireSession, async (request, response) => {
    response.json(await tradeData.listProducts());
  });
  return router;
}
