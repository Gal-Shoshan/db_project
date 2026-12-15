/**
 * @file Tests for the HTTP API: the routes, their status codes and the error responses.
 *
 * The server runs on the MySQL database inside one transaction that is
 * rolled back after the last test, with real country and product ids. Each
 * request carries a session token of the country it acts for.
 */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.js";
import { AccountService } from "./services/accountService.js";
import { hashPassword } from "./services/passwords.js";
import { MatcherService } from "./services/matcherService.js";
import { SessionTokens } from "./services/sessionTokens.js";
import { TradeDataService } from "./services/tradeDataService.js";
import { DATABASE_SKIP_REASON, TestDatabasePool } from "./testing/testDatabase.js";

const APPROVAL_TIMEOUT_MS = 60_000;
const JSON_HEADERS = Object.freeze({ "Content-Type": "application/json" });
const BODY_OVER_LIMIT_LENGTH = 200_000;
const IMPORTER = "1";
const EXPORTER = "2";
const LISTER = "8";
const STRANGER = "12";
const UNKNOWN_COUNTRY = "999999";
const DEFAULT_PASSWORD = "give us 100 please";
const SESSION_SECRET = "a test secret that is long enough to sign tokens";
const SESSION_LIFETIME_MS = 300_000;

/**
 * Product ids from the Products table; each test uses its own product to keep the tests apart.
 *
 * @type {Readonly<Record<string, string>>}
 */
const PRODUCT = Object.freeze({
  flow: "15",
  approval: "27",
  rejection: "44",
  stranger: "56",
  cancelling: "71",
  listing: "75",
  wholeNumbers: "79",
  missing: "83",
  totals: "89",
  offerTotals: "97",
});

let databasePool;
let testDatabase;
let server;
let baseUrl;
let sessions;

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
 * @param {string | null} [actingCountryId=IMPORTER] - Country whose session token the request carries, or null for none.
 * @returns {Promise<ApiResponse>} The status and the parsed body.
 */
async function send(method, path, body, actingCountryId = IMPORTER) {
  const authorization =
    actingCountryId === null ? {} : { Authorization: `Bearer ${sessions.issue(actingCountryId).token}` };
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { ...JSON_HEADERS, ...authorization },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

/**
 * Gives countries the default password inside the test transaction, so the tests do not depend on the passwords stored in the database.
 *
 * @param {import("./database/dbService.js").DbService} db - The DB service of the test transaction.
 * @param {ReadonlyArray<string>} countryIds - The countries.
 * @returns {Promise<void>}
 */
async function useDefaultPasswords(db, countryIds) {
  for (const countryId of countryIds) {
    const { PasswordHash } = await db.findCountryPassword(countryId);
    await db.updatePasswordHash(countryId, PasswordHash, await hashPassword(DEFAULT_PASSWORD));
  }
}

/**
 * Places an offer and an order of the same amount, which the matcher joins in one proposed deal.
 *
 * @param {string} productId - Product of both; use one product per test to keep tests apart.
 * @returns {Promise<{order: any, offer: any, deal: any}>} The order, the offer and their deal.
 */
async function placeMatchingPair(productId) {
  const offer = await send("POST", "/offers", { userId: EXPORTER, productId, amount: 50 }, EXPORTER);
  const order = await send("POST", "/orders", { userId: IMPORTER, productId, amount: 50 });
  const deals = await send("GET", `/deals?productId=${productId}`);
  return { order: order.body, offer: offer.body, deal: deals.body[0] };
}

describe("HTTP API on the database", { skip: DATABASE_SKIP_REASON }, () => {
  before(async () => {
    databasePool = new TestDatabasePool();
    testDatabase = await databasePool.open();
    await useDefaultPasswords(testDatabase.db, [IMPORTER, EXPORTER]);
    const matcher = new MatcherService({
      db: testDatabase.db,
      now: () => new Date(),
      dealApprovalTimeoutMs: APPROVAL_TIMEOUT_MS,
    });
    sessions = new SessionTokens({ secret: SESSION_SECRET, lifetimeMs: SESSION_LIFETIME_MS, now: () => new Date() });
    server = createApp({
      matcher,
      accounts: new AccountService(testDatabase.db),
      tradeData: new TradeDataService(testDatabase.db),
      sessions,
    }).listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await testDatabase.rollback();
    await databasePool.close();
  });

  it("answers the health check", async () => {
    const response = await send("GET", "/health");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { status: "ok" });
  });

  it("places an offer and an order, and proposes a deal between them", async () => {
    const offer = await send("POST", "/offers", { userId: EXPORTER, productId: PRODUCT.flow, amount: 80 }, EXPORTER);
    const order = await send("POST", "/orders", { userId: IMPORTER, productId: PRODUCT.flow, amount: 50 });
    const deals = await send("GET", `/deals?productId=${PRODUCT.flow}&userId=${IMPORTER}&status=proposed`);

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
    const { order, deal } = await placeMatchingPair(PRODUCT.approval);

    const afterImporter = await send("POST", `/deals/${deal.id}/approve`, { userId: IMPORTER });
    const afterExporter = await send("POST", `/deals/${deal.id}/approve`, { userId: EXPORTER }, EXPORTER);
    const filledOrder = await send("GET", `/orders/${order.id}`);
    const readDeal = await send("GET", `/deals/${deal.id}`);

    assert.equal(afterImporter.status, 200);
    assert.equal(afterImporter.body.status, "proposed");
    assert.equal(afterExporter.body.status, "approved");
    assert.equal(filledOrder.body.status, "filled");
    assert.equal(readDeal.body.status, "approved");
  });

  it("rejects a deal, deletes it, and refuses a second answer", async () => {
    const { offer, deal } = await placeMatchingPair(PRODUCT.rejection);

    const rejected = await send("POST", `/deals/${deal.id}/reject`, { userId: EXPORTER }, EXPORTER);
    const secondAnswer = await send("POST", `/deals/${deal.id}/approve`, { userId: IMPORTER });
    const readDeal = await send("GET", `/deals/${deal.id}`);
    const freedOffer = await send("GET", `/offers/${offer.id}`, undefined, EXPORTER);

    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.status, "rejected");
    assert.equal(rejected.body.rejectedBy, EXPORTER);
    assert.equal(secondAnswer.status, 404);
    assert.equal(readDeal.status, 404);
    assert.equal(freedOffer.body.unmatchedAmount, 50);
  });

  it("lets a side reject after confirming, but not once both sides approved", async () => {
    const { deal } = await placeMatchingPair(PRODUCT.rejection);
    await send("POST", `/deals/${deal.id}/approve`, { userId: IMPORTER });
    const rejected = await send("POST", `/deals/${deal.id}/reject`, { userId: IMPORTER });

    const approvedPair = await placeMatchingPair(PRODUCT.approval);
    await send("POST", `/deals/${approvedPair.deal.id}/approve`, { userId: IMPORTER });
    await send("POST", `/deals/${approvedPair.deal.id}/approve`, { userId: EXPORTER }, EXPORTER);
    const tooLate = await send("POST", `/deals/${approvedPair.deal.id}/reject`, { userId: EXPORTER }, EXPORTER);

    assert.equal(rejected.status, 200);
    assert.equal(tooLate.status, 409);
    assert.equal(tooLate.body.error.code, "deal_not_proposed");
  });

  it("sets an order total up and down, never below the amount received", async () => {
    const { deal } = await placeMatchingPair(PRODUCT.totals);
    await send("POST", `/deals/${deal.id}/approve`, { userId: IMPORTER });
    await send("POST", `/deals/${deal.id}/approve`, { userId: EXPORTER }, EXPORTER);
    /**
     * Builds the body that sets the importer's total of the test product.
     *
     * @param {number} amount - The new total.
     * @returns {object} The request body.
     */
    const body = (amount) => ({ userId: IMPORTER, productId: PRODUCT.totals, amount });

    const raised = await send("PUT", "/orders/total", body(80));
    const lowered = await send("PUT", "/orders/total", body(50));
    const tooLow = await send("PUT", "/orders/total", body(49));
    const orders = await send("GET", `/orders?userId=${IMPORTER}&productId=${PRODUCT.totals}`);

    assert.equal(raised.status, 200);
    assert.deepEqual(raised.body, { userId: IMPORTER, productId: PRODUCT.totals, amount: 80, minimumAmount: 50, cancelledDealIds: [] });
    assert.equal(lowered.body.amount, 50);
    assert.equal(tooLow.status, 400);
    assert.equal(tooLow.body.error.code, "amount_too_low");
    assert.equal(tooLow.body.error.message, "The amount ordered can't be lower than the amount received (50).");
    const openTotal = orders.body.filter((order) => order.status !== "cancelled").reduce((sum, order) => sum + order.amount, 0);
    assert.equal(openTotal, 50);
  });

  it("refuses an offer total below the ordered amount", async () => {
    const { deal } = await placeMatchingPair(PRODUCT.offerTotals);
    await send("POST", `/deals/${deal.id}/approve`, { userId: IMPORTER });
    await send("POST", `/deals/${deal.id}/approve`, { userId: EXPORTER }, EXPORTER);

    const tooLow = await send("PUT", "/offers/total", { productId: PRODUCT.offerTotals, amount: 10 }, EXPORTER);
    const atMinimum = await send("PUT", "/offers/total", { productId: PRODUCT.offerTotals, amount: 50 }, EXPORTER);

    assert.equal(tooLow.status, 400);
    assert.equal(tooLow.body.error.message, "The amount offered can't be lower than the ordered amount (50).");
    assert.equal(atMinimum.status, 200);
  });

  it("refuses an answer from a user who is not part of the deal", async () => {
    const { deal } = await placeMatchingPair(PRODUCT.stranger);

    const answer = await send("POST", `/deals/${deal.id}/approve`, { userId: STRANGER }, STRANGER);
    const read = await send("GET", `/deals/${deal.id}`, undefined, STRANGER);

    for (const response of [answer, read]) {
      assert.equal(response.status, 403);
      assert.equal(response.body.error.code, "not_a_deal_party");
    }
  });

  it("refuses data requests without a session", async () => {
    const response = await send("GET", "/products", undefined, null);

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, "session_expired");
  });

  it("refuses to read or cancel another country's order, or read its expected imports", async () => {
    const order = await send("POST", "/orders", { productId: PRODUCT.cancelling, amount: 3 });

    const read = await send("GET", `/orders/${order.body.id}`, undefined, EXPORTER);
    const cancel = await send("DELETE", `/orders/${order.body.id}`, undefined, EXPORTER);
    const imports = await send("GET", `/countries/${IMPORTER}/expected-imports`, undefined, EXPORTER);
    const stillOpen = await send("GET", `/orders/${order.body.id}`);

    for (const response of [read, cancel, imports]) {
      assert.equal(response.status, 403);
      assert.equal(response.body.error.code, "not_your_country");
    }
    assert.equal(stillOpen.body.status, "open");
  });

  it("cancels an order once", async () => {
    const order = await send("POST", "/orders", { userId: IMPORTER, productId: PRODUCT.cancelling, amount: 5 });

    const cancelled = await send("DELETE", `/orders/${order.body.id}`);
    const again = await send("DELETE", `/orders/${order.body.id}`);

    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, "cancelled");
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, "listing_not_open");
  });

  it("lists orders by user and status", async () => {
    await send("POST", "/orders", { userId: LISTER, productId: PRODUCT.listing, amount: 5 }, LISTER);
    const cancelled = await send("POST", "/orders", { userId: LISTER, productId: PRODUCT.listing, amount: 7 }, LISTER);
    await send("DELETE", `/orders/${cancelled.body.id}`, undefined, LISTER);

    const openOrders = await send("GET", `/orders?userId=${LISTER}&status=open`, undefined, LISTER);
    const offers = await send("GET", `/offers?userId=${LISTER}`, undefined, LISTER);

    assert.deepEqual(openOrders.body.map((order) => order.amount), [5]);
    assert.deepEqual(offers.body, []);
  });

  it("accepts whole-number ids and returns them as strings", async () => {
    const order = await send("POST", "/orders", { userId: 9, productId: Number(PRODUCT.wholeNumbers), amount: 5 }, "9");

    assert.equal(order.status, 201);
    assert.equal(order.body.userId, "9");
    assert.equal(order.body.productId, PRODUCT.wholeNumbers);
  });

  it("refuses invalid orders", async () => {
    const invalidBodies = [
      { userId: IMPORTER, productId: PRODUCT.flow, amount: 0 },
      { userId: IMPORTER, productId: PRODUCT.flow, amount: 1.5 },
      { userId: IMPORTER, productId: PRODUCT.flow, amount: "5" },
      { userId: IMPORTER, productId: PRODUCT.flow },
      { userId: "", productId: PRODUCT.flow, amount: 5 },
      { userId: "importer", productId: PRODUCT.flow, amount: 5 },
      { userId: "-1", productId: PRODUCT.flow, amount: 5 },
      { userId: IMPORTER, productId: "99999999999", amount: 5 },
      { userId: IMPORTER, productId: { id: 1 }, amount: 5 },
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
    const repeatedUser = await send("GET", "/orders?userId=1&userId=2");

    assert.equal(unknownStatus.status, 400);
    assert.equal(unknownStatus.body.error.code, "invalid_request");
    assert.equal(repeatedUser.status, 400);
  });

  it("answers 404 for unknown orders, offers, deals and routes", async () => {
    const order = await send("POST", "/orders", { userId: IMPORTER, productId: PRODUCT.missing, amount: 5 });
    const paths = ["/orders/unknown", "/orders/999999", `/offers/${order.body.id}`, "/deals/unknown", "/unknown"];
    for (const path of paths) {
      const response = await send("GET", path);

      assert.equal(response.status, 404, path);
      assert.equal(response.body.error.code, "not_found");
    }
  });

  it("lists the countries and the products", async () => {
    const countries = await send("GET", "/countries");
    const products = await send("GET", "/products");

    assert.equal(countries.status, 200);
    assert.ok(countries.body.some((country) => country.id === IMPORTER && country.name === "Armenia"));
    assert.ok(products.body.some((product) => product.id === PRODUCT.flow && product.name === "Wheat"));
  });

  it("returns a country's expected imports with its orders and receipts", async () => {
    const before = await send("GET", `/countries/${IMPORTER}/expected-imports`);
    const [firstItem] = before.body;
    const { deal } = await placeMatchingPair(firstItem.productId);
    await send("POST", `/deals/${deal.id}/approve`, { userId: IMPORTER });
    await send("POST", `/deals/${deal.id}/approve`, { userId: EXPORTER }, EXPORTER);

    const response = await send("GET", `/countries/${IMPORTER}/expected-imports`);

    assert.equal(response.status, 200);
    assert.deepEqual(Object.keys(firstItem), [
      "id",
      "productId",
      "productName",
      "recommendedAmount",
      "orderedAmount",
      "receivedAmount",
      "yearlyImports",
    ]);
    assert.ok(response.body.every((item) => item.recommendedAmount >= 1));
    const updatedItem = response.body.find((item) => item.productId === firstItem.productId);
    assert.equal(updatedItem.orderedAmount, firstItem.orderedAmount + 50);
    assert.equal(updatedItem.receivedAmount, firstItem.receivedAmount + 50);
  });

  it("returns a country's export availability with its offers and shipments", async () => {
    const response = await send("GET", `/countries/${EXPORTER}/export-availability`, undefined, EXPORTER);

    assert.equal(response.status, 200);
    assert.ok(response.body.length > 0);
    for (const item of response.body) {
      assert.deepEqual(Object.keys(item), [
        "id",
        "productId",
        "productName",
        "availableAmount",
        "recommendedAmount",
        "offeredAmount",
        "orderedAmount",
        "yearlyExports",
      ]);
      assert.ok(item.recommendedAmount <= item.availableAmount, item.productName);
    }
  });

  it("signs a country in with the default password", async () => {
    const response = await send("POST", "/sign-in", { countryId: IMPORTER, password: DEFAULT_PASSWORD });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { id: IMPORTER, name: "Armenia" });
  });

  it("refuses a wrong password and an unknown country with the same error", async () => {
    const wrongPassword = await send("POST", "/sign-in", { countryId: IMPORTER, password: "give us 99 please" });
    const unknownCountry = await send("POST", "/sign-in", { countryId: UNKNOWN_COUNTRY, password: DEFAULT_PASSWORD });

    for (const response of [wrongPassword, unknownCountry]) {
      assert.equal(response.status, 401);
      assert.equal(response.body.error.code, "wrong_credentials");
    }
    assert.equal(wrongPassword.body.error.message, unknownCountry.body.error.message);
  });

  it("refuses a sign-in without a password or with a country that is not an id", async () => {
    const noPassword = await send("POST", "/sign-in", { countryId: IMPORTER });
    const badCountry = await send("POST", "/sign-in", { countryId: "Armenia", password: DEFAULT_PASSWORD });

    assert.equal(noPassword.status, 400);
    assert.equal(badCountry.status, 400);
  });

  it("changes only the signed-in country's password, after checking the current one", async () => {
    const newPassword = "a brand new password";

    const changed = await send("PUT", `/countries/${IMPORTER}/password`, {
      currentPassword: DEFAULT_PASSWORD,
      newPassword,
    });
    const withNew = await send("POST", "/sign-in", { countryId: IMPORTER, password: newPassword });
    const withOld = await send("POST", "/sign-in", { countryId: IMPORTER, password: DEFAULT_PASSWORD });
    const otherCountry = await send("POST", "/sign-in", { countryId: EXPORTER, password: DEFAULT_PASSWORD });

    assert.equal(changed.status, 200);
    assert.deepEqual(changed.body, { id: IMPORTER, name: "Armenia" });
    assert.ok(!JSON.stringify(changed.body).includes(newPassword));
    assert.equal(withNew.status, 200);
    assert.equal(withOld.status, 401);
    assert.equal(otherCountry.status, 200);
  });

  it("refuses a wrong current password and keeps the stored one", async () => {
    const response = await send(
      "PUT",
      `/countries/${EXPORTER}/password`,
      { currentPassword: "not the password", newPassword: "another new password" },
      EXPORTER,
    );
    const withDefault = await send("POST", "/sign-in", { countryId: EXPORTER, password: DEFAULT_PASSWORD });

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, "wrong_credentials");
    assert.equal(response.body.error.message, "The current password is wrong.");
    assert.equal(withDefault.status, 200);
  });

  it("refuses a new password shorter than 8 characters", async () => {
    const response = await send(
      "PUT",
      `/countries/${EXPORTER}/password`,
      { currentPassword: DEFAULT_PASSWORD, newPassword: "short" },
      EXPORTER,
    );

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, "invalid_request");
    assert.match(response.body.error.message, /newPassword must be a string of 8 to 256 characters/);
  });

  it("refuses a country id that is not a whole number", async () => {
    const response = await send("GET", "/countries/abc/expected-imports");

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, "invalid_request");
  });
});
