/**
 * @file HTTP routes for the countries and for the signed-in country's expected imports and export availability.
 */

import { Router } from "express";
import { requireOwnCountry, requireSession } from "../middleware/session.js";
import { parseCountryId } from "../schemas/requestSchemas.js";

/**
 * Returns the signed-in country, refusing a path that names another one.
 *
 * @param {import("express").Request} request - A request with a session and a countryId path parameter.
 * @returns {string} The signed-in country.
 * @throws {MatcherError} If the path id is invalid or names another country.
 */
const ownPathCountry = (request) => requireOwnCountry(request, parseCountryId(request.params.countryId));

/**
 * Builds the country routes.
 *
 * The country list is public, because the sign-in page shows it before
 * anyone signs in. Each country's own data needs that country's session.
 *
 * @param {import("../services/tradeDataService.js").TradeDataService} tradeData - The screens' data.
 * @returns {import("express").Router} The router to mount at the countries path.
 */
export function createCountryRouter(tradeData) {
  const router = Router();
  router.get("/", async (request, response) => {
    response.json(await tradeData.listCountries());
  });
  router.get("/:countryId/expected-imports", requireSession, async (request, response) => {
    response.json(await tradeData.listExpectedImports(ownPathCountry(request)));
  });
  router.get("/:countryId/export-availability", requireSession, async (request, response) => {
    response.json(await tradeData.listExportAvailability(ownPathCountry(request)));
  });
  return router;
}
