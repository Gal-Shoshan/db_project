/**
 * @file URL paths of the pages, shared by the route table and every link.
 */

/**
 * Path of each page.
 *
 * @type {Readonly<Record<"home" | "signIn" | "signUp" | "personalArea" | "sell" | "sellOrders" | "sellExportAvailability" | "buy" | "buyExpectedImport" | "buyPendingOrders" | "buyPurchases" | "profile", string>>}
 */
export const ROUTES = Object.freeze({
  home: "/",
  signIn: "/sign-in",
  signUp: "/sign-up",
  personalArea: "/personal-area",
  sell: "/personal-area/sell",
  sellOrders: "/personal-area/sell/orders",
  sellExportAvailability: "/personal-area/sell/export-availability",
  buy: "/personal-area/buy",
  buyExpectedImport: "/personal-area/buy/expected-import",
  buyPendingOrders: "/personal-area/buy/pending-orders",
  buyPurchases: "/personal-area/buy/purchases",
  profile: "/personal-area/profile",
});
