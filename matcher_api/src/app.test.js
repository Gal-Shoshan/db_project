/**
 * @file Tests for the HTTP API: the routes, their status codes and the error responses.
 */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.js";
import { TradeStore } from "./repositories/tradeStore.js";
import { MatcherService } from "./services/matcherService.js";

const APPROVAL_TIMEOUT_MS = 60_000;
const JSON_HEADERS = Object.freeze({ "Content-Type": "application/json" });
const BODY_OVER_LIMIT_LENGTH = 200_000;

let server;
let baseUrl;

/**
 * The parts of a response that the tests check.
 *
 * @typedef {object} ApiResponse
 * @property {number} status - HTTP status code.
 * @property {any} body - The parsed JSON body.
 */

/**
 * Sends a request to the test server.
 *
 * @param {string} method - HTTP method.
 * @param {string} path - Path and query, starting with a slash.
 * @param {unknown} [body] - Value to send as the JSON body, if any.
 * @returns {Promise<ApiResponse>} The status and the parsed body.
 */
async function send(method, path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: JSON_HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

/**
 * Places an offer and an order of the same amount, which the matcher joins in one proposed deal.
 *
 * @param {string} productId - Product of both; use one product per test to keep tests apart.
 * @returns {Promise<{order: any, offer: any, deal: any}>} The order, the offer and their deal.
 */
async function placeMatchingPair(productId) {
  const offer = await send("POST", "/offers", { userId: "exporter", productId, amount: 50 });
  const order = await send("POST", "/orders", { userId: "importer", productId, amount: 50 });
  const deals = await send("GET", `/deals?productId=${productId}`);
  return { order: order.body, offer: offer.body, deal: deals.body[0] };
}

describe("matcher HTTP API", () => {
  before(async () => {
    const service = new MatcherService({
      store: new TradeStore(),
      now: () => new Date(),
      dealApprovalTimeoutMs: APPROVAL_TIMEOUT_MS,
    });
    server = createApp(service).listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it("answers the health check", async () => {
    const response = await send("GET", "/health");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { status: "ok" });
  });

  it("places an offer and an order, and proposes a deal between them", async () => {
    const offer = await send("POST", "/offers", { userId: "exporter", productId: "flow", amount: 80 });
    const order = await send("POST", "/orders", { userId: "importer", productId: "flow", amount: 50 });
    const deals = await send("GET", "/deals?productId=flow&userId=importer&status=proposed");

    assert.equal(offer.status, 201);
    assert.equal(order.status, 201);
    assert.equal(order.body.proposedAmount, 50);
    assert.equal(order.body.status, "open");
    assert.equal(deals.status, 200);
    assert.equal(deals.body.length, 1);
    assert.equal(deals.body[0].orderId, order.body.id);
    assert.equal(deals.body[0].offerId, offer.body.id);
    assert.equal(deals.body[0].amount, 50);
    assert.ok(Date.parse(deals.body[0].expiresAt) > Date.parse(deals.body[0].createdAt));
  });

  it("approves a deal after both sides approve, and fills the order", async () => {
    const { order, deal } = await placeMatchingPair("approval");

    const afterImporter = await send("POST", `/deals/${deal.id}/approve`, { userId: "importer" });
    const afterExporter = await send("POST", `/deals/${deal.id}/approve`, { userId: "exporter" });
    const filledOrder = await send("GET", `/orders/${order.id}`);
    const readDeal = await send("GET", `/deals/${deal.id}`);

    assert.equal(afterImporter.status, 200);
    assert.equal(afterImporter.body.status, "proposed");
    assert.equal(afterExporter.body.status, "approved");
    assert.equal(filledOrder.body.status, "filled");
    assert.equal(readDeal.body.status, "approved");
  });

  it("rejects a deal and refuses a second answer", async () => {
    const { offer, deal } = await placeMatchingPair("rejection");

    const rejected = await send("POST", `/deals/${deal.id}/reject`, { userId: "exporter" });
    const secondAnswer = await send("POST", `/deals/${deal.id}/approve`, { userId: "importer" });
    const freedOffer = await send("GET", `/offers/${offer.id}`);

    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.rejectedBy, "exporter");
    assert.equal(secondAnswer.status, 409);
    assert.equal(secondAnswer.body.error.code, "deal_not_proposed");
    assert.equal(freedOffer.body.unmatchedAmount, 50);
  });

  it("refuses an answer from a user who is not part of the deal", async () => {
    const { deal } = await placeMatchingPair("stranger");

    const response = await send("POST", `/deals/${deal.id}/approve`, { userId: "stranger" });

    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, "not_a_deal_party");
  });

  it("cancels an order once", async () => {
    const order = await send("POST", "/orders", { userId: "importer", productId: "cancelling", amount: 5 });

    const cancelled = await send("DELETE", `/orders/${order.body.id}`);
    const again = await send("DELETE", `/orders/${order.body.id}`);

    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, "cancelled");
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, "listing_not_open");
  });

  it("lists orders by user and status", async () => {
    await send("POST", "/orders", { userId: "lister", productId: "listing", amount: 5 });
    const cancelled = await send("POST", "/orders", { userId: "lister", productId: "listing", amount: 7 });
    await send("DELETE", `/orders/${cancelled.body.id}`);

    const openOrders = await send("GET", "/orders?userId=lister&status=open");
    const offers = await send("GET", "/offers?userId=lister");

    assert.deepEqual(openOrders.body.map((order) => order.amount), [5]);
    assert.deepEqual(offers.body, []);
  });

  it("accepts whole-number ids and returns them as strings", async () => {
    const order = await send("POST", "/orders", { userId: 100, productId: 2511, amount: 5 });

    assert.equal(order.status, 201);
    assert.equal(order.body.userId, "100");
    assert.equal(order.body.productId, "2511");
  });

  it("refuses invalid orders", async () => {
    const invalidBodies = [
      { userId: "importer", productId: "wheat", amount: 0 },
      { userId: "importer", productId: "wheat", amount: 1.5 },
      { userId: "importer", productId: "wheat", amount: "5" },
      { userId: "importer", productId: "wheat" },
      { userId: "", productId: "wheat", amount: 5 },
      { productId: "wheat", amount: 5 },
      { userId: "importer", productId: { id: 1 }, amount: 5 },
      ["not", "an", "object"],
    ];
    for (const body of invalidBodies) {
      const response = await send("POST", "/orders", body);

      assert.equal(response.status, 400, JSON.stringify(body));
      assert.equal(response.body.error.code, "invalid_request");
      assert.equal(typeof response.body.error.message, "string");
    }
  });

  it("refuses a request without a body", async () => {
    const response = await send("POST", "/orders");

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, "invalid_request");
  });

  it("refuses a body that is not JSON, and a body that is too large", async () => {
    const tooLargeBody = JSON.stringify({ userId: "x".repeat(BODY_OVER_LIMIT_LENGTH) });
    const malformed = await fetch(`${baseUrl}/orders`, { method: "POST", headers: JSON_HEADERS, body: "{oops" });
    const tooLarge = await fetch(`${baseUrl}/orders`, { method: "POST", headers: JSON_HEADERS, body: tooLargeBody });

    assert.equal(malformed.status, 400);
    assert.deepEqual(await malformed.json(), {
      error: { code: "invalid_body", message: "The request body is not valid JSON." },
    });
    assert.equal(tooLarge.status, 413);
    assert.equal((await tooLarge.json()).error.code, "invalid_body");
  });

  it("refuses an unknown status filter and a repeated filter", async () => {
    const unknownStatus = await send("GET", "/deals?status=done");
    const repeatedUser = await send("GET", "/orders?userId=a&userId=b");

    assert.equal(unknownStatus.status, 400);
    assert.equal(unknownStatus.body.error.code, "invalid_request");
    assert.equal(repeatedUser.status, 400);
  });

  it("answers 404 for unknown orders, offers, deals and routes", async () => {
    const order = await send("POST", "/orders", { userId: "importer", productId: "missing", amount: 5 });
    const paths = ["/orders/unknown", `/offers/${order.body.id}`, "/deals/unknown", "/unknown"];
    for (const path of paths) {
      const response = await send("GET", path);

      assert.equal(response.status, 404, path);
      assert.equal(response.body.error.code, "not_found");
    }
  });
});
