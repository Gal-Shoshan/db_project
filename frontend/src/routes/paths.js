/**
 * @file URL paths of the pages, shared by the route table and every link.
 */

/**
 * Path of each page.
 *
 * @type {Readonly<Record<"home" | "signIn" | "personalArea" | "sell" | "sellExportAvailability" | "sellDealProposals" | "buy" | "buyExpectedImport" | "buyDealProposals", string>>}
 */
export const ROUTES = Object.freeze({
  home: "/",
  signIn: "/sign-in",
  personalArea: "/personal-area",
  sell: "/personal-area/sell",
  sellExportAvailability: "/personal-area/sell/export-availability",
  sellDealProposals: "/personal-area/sell/deal-proposals",
  buy: "/personal-area/buy",
  buyExpectedImport: "/personal-area/buy/expected-import",
  buyDealProposals: "/personal-area/buy/deal-proposals",
});
