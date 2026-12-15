/**
 * @file Tests for turning matcher deals into deal proposals, the deal status rules, and filtering and sorting deal proposals.
 */

import { describe, expect, it } from "vitest";
import { NO_DEAL_FILTERS, parseDealProposalQuery, toDealProposalSearchParams } from "./dealProposalQuery.js";
import { DEAL_STATUSES, getDealStatus, toDealProposals, withYourConfirmation } from "./dealProposals.js";
import { DEFAULT_DEAL_SORT } from "./dealProposalsConfig.js";
import { listDealCountries, searchDealProposals } from "./searchDealProposals.js";

/**
 * Builds a deal with the given values and defaults for the rest.
 *
 * @param {Partial<import("./dealProposals.js").DealProposal>} values - Values that differ from the defaults.
 * @returns {import("./dealProposals.js").DealProposal} The deal.
 */
const buildDeal = (values) => ({
  id: "DI01",
  side: "import",
  countryName: "Brazil",
  productName: "Rice",
  amount: 10,
  isConfirmedByYou: false,
  isConfirmedByThem: false,
  ...values,
});

const DEALS = Object.freeze([
  buildDeal({ id: "DI01", countryName: "Canada", productName: "Wheat", amount: 40 }),
  buildDeal({ id: "DI02", countryName: "Brazil", productName: "Rice", amount: 90, isConfirmedByThem: true }),
  buildDeal({ id: "DI03", countryName: "Canada", productName: "Corn", amount: 5, isConfirmedByYou: true }),
  buildDeal({
    id: "DI04",
    countryName: "Japan",
    productName: "Barley",
    amount: 60,
    isConfirmedByYou: true,
    isConfirmedByThem: true,
  }),
]);

/**
 * Returns the codes of the deals the query shows, in display order.
 *
 * @param {Partial<import("./dealProposalQuery.js").DealProposalQuery>} query - Filters and sort order that differ from the defaults.
 * @returns {string[]} The deal codes.
 */
const shownIds = (query) =>
  searchDealProposals(DEALS, { ...NO_DEAL_FILTERS, sort: DEFAULT_DEAL_SORT, ...query }).map((deal) => deal.id);

describe("getDealStatus", () => {
  it("names whose confirmation the deal waits for, and is fulfilled once both sides confirm", () => {
    expect(DEALS.map(getDealStatus)).toEqual([
      DEAL_STATUSES.PENDING_BOTH_SIDES,
      DEAL_STATUSES.PENDING_YOUR_SIDE,
      DEAL_STATUSES.PENDING_THEIR_SIDE,
      DEAL_STATUSES.FULFILLED,
    ]);
  });

  it("moves a deal on when the user confirms it", () => {
    expect(getDealStatus(withYourConfirmation(DEALS[0]))).toBe(DEAL_STATUSES.PENDING_THEIR_SIDE);
    expect(getDealStatus(withYourConfirmation(DEALS[1]))).toBe(DEAL_STATUSES.FULFILLED);
  });
});

describe("searchDealProposals", () => {
  it("puts the deals that wait for the user first by default", () => {
    expect(shownIds({})).toEqual(["DI02", "DI01", "DI03", "DI04"]);
  });

  it("sorts by amount, product name and country", () => {
    expect(shownIds({ sort: "amount-desc" })).toEqual(["DI02", "DI04", "DI01", "DI03"]);
    expect(shownIds({ sort: "amount-asc" })).toEqual(["DI03", "DI01", "DI04", "DI02"]);
    expect(shownIds({ sort: "product-asc" })).toEqual(["DI04", "DI03", "DI02", "DI01"]);
    expect(shownIds({ sort: "country-asc" })).toEqual(["DI02", "DI03", "DI01", "DI04"]);
  });

  it("keeps a deal that matches any selected value of every group in use", () => {
    expect(shownIds({ statuses: [DEAL_STATUSES.PENDING_BOTH_SIDES, DEAL_STATUSES.FULFILLED] })).toEqual([
      "DI01",
      "DI04",
    ]);
    expect(shownIds({ countries: ["Canada"] })).toEqual(["DI01", "DI03"]);
    expect(shownIds({ countries: ["Canada"], statuses: [DEAL_STATUSES.PENDING_THEIR_SIDE] })).toEqual(["DI03"]);
  });
});

describe("listDealCountries", () => {
  it("lists each country once, from A to Z", () => {
    expect(listDealCountries(DEALS)).toEqual(["Brazil", "Canada", "Japan"]);
  });
});

describe("dealProposalQuery", () => {
  it("round-trips the filters and sort order through the URL, dropping unknown values", () => {
    const query = { statuses: [DEAL_STATUSES.FULFILLED], countries: ["Japan"], sort: "amount-asc" };
    const params = toDealProposalSearchParams(query);
    params.append("status", "unknown");
    params.append("country", "Atlantis");

    expect(parseDealProposalQuery(params, ["Brazil", "Japan"])).toEqual(query);
  });

  it("leaves out every default value", () => {
    expect(toDealProposalSearchParams({ ...NO_DEAL_FILTERS, sort: DEFAULT_DEAL_SORT }).toString()).toBe("");
  });
});

describe("toDealProposals", () => {
  const names = {
    countryId: "1",
    products: [{ id: "15", name: "Wheat" }],
    countries: [
      { id: "1", name: "Armenia" },
      { id: "2", name: "Afghanistan" },
    ],
  };

  /**
   * Builds a matcher deal between Armenia (1) and Afghanistan (2) for wheat.
   *
   * @param {object} values - Values that differ from the defaults.
   * @returns {object} The deal in the matcher's shape.
   */
  const serverDeal = (values) => ({
    id: "d1",
    productId: "15",
    importerId: "1",
    exporterId: "2",
    amount: 30,
    status: "proposed",
    importerApproved: true,
    exporterApproved: false,
    ...values,
  });

  it("shows the deal from the user's side, with the other country's and the product's names", () => {
    const [importDeal, exportDeal] = toDealProposals(
      [serverDeal({}), serverDeal({ id: "d2", importerId: "2", exporterId: "1" })],
      names,
    );

    expect(importDeal).toEqual({
      id: "d1",
      side: "import",
      countryName: "Afghanistan",
      productName: "Wheat",
      amount: 30,
      isConfirmedByYou: true,
      isConfirmedByThem: false,
    });
    expect(exportDeal).toMatchObject({ side: "export", isConfirmedByYou: false, isConfirmedByThem: true });
  });

  it("leaves out rejected and expired deals", () => {
    const deals = [serverDeal({ status: "rejected" }), serverDeal({ status: "expired" }), serverDeal({ status: "approved" })];

    expect(toDealProposals(deals, names).map((deal) => deal.id)).toEqual(["d1"]);
  });
});
