/**
 * @file HTTP routes that sign a country in and out, say who is signed in, and move a session into a cookie.
 */

import { Router } from "express";
import {
  clearSessionCookie,
  requireSession,
  sendSessionCookie,
  sendSessionHeader,
} from "../middleware/session.js";
import { parseSignInRequest } from "../schemas/requestSchemas.js";

const HTTP_NO_CONTENT = 204;

/**
 * Builds the session routes.
 *
 * @param {import("../services/accountService.js").AccountService} accounts - Checks the passwords and finds the signed-in country.
 * @param {import("../services/sessionTokens.js").SessionTokens} sessions - Issues the session tokens.
 * @returns {import("express").Router} The router to mount at the root path.
 */
export function createSessionRouter(accounts, sessions) {
  const router = Router();
  router.post("/sign-in", async (request, response) => {
    const { countryId, password, useCookie } = parseSignInRequest(request.body);
    const country = await accounts.signIn({ countryId, password });
    const sendSession = useCookie ? sendSessionCookie : sendSessionHeader;
    sendSession(request, response, sessions, country.id);
    response.json(country);
  });
  router.get("/session", requireSession, async (request, response) => {
    response.json(await accounts.findCountry(request.session.countryId));
  });
  router.post("/session/cookie", requireSession, async (request, response) => {
    const country = await accounts.findCountry(request.session.countryId);
    sendSessionCookie(request, response, sessions, country.id);
    response.json(country);
  });
  router.post("/sign-out", (request, response) => {
    clearSessionCookie(request, response);
    response.status(HTTP_NO_CONTENT).end();
  });
  return router;
}
