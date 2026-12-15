/**
 * @file HTTP route that changes the signed-in country's password.
 */

import { Router } from "express";
import { requireOwnCountry, requireSession } from "../middleware/session.js";
import { parseCountryId, parsePasswordChange } from "../schemas/requestSchemas.js";

/**
 * Builds the account routes.
 *
 * @param {import("../services/accountService.js").AccountService} accounts - Checks and changes the passwords.
 * @returns {import("express").Router} The router to mount at the root path.
 */
export function createAccountRouter(accounts) {
  const router = Router();
  router.put("/countries/:countryId/password", requireSession, async (request, response) => {
    const countryId = requireOwnCountry(request, parseCountryId(request.params.countryId));
    response.json(await accounts.changePassword({ countryId, ...parsePasswordChange(request.body) }));
  });
  return router;
}
