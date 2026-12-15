/**
 * @file The deal proposal entity: an amount of one product to import from, or export to, another country, and the rules for its status.
 *
 * A deal is fulfilled once both sides confirm it. Until then its status says
 * whose confirmation it is waiting for.
 */

/**
 * The two sides a deal can have for the user.
 *
 * @type {Readonly<{IMPORT: "import", EXPORT: "export"}>}
 */
export const DEAL_SIDES = Object.freeze({
  IMPORT: "import",
  EXPORT: "export",
});

/**
 * The states of a deal, in the order the Status sort shows them: the deals that wait for the user come first.
 *
 * @type {Readonly<{PENDING_YOUR_SIDE: "pending-your-side", PENDING_BOTH_SIDES: "pending-both-sides", PENDING_THEIR_SIDE: "pending-their-side", FULFILLED: "fulfilled"}>}
 */
export const DEAL_STATUSES = Object.freeze({
  PENDING_YOUR_SIDE: "pending-your-side",
  PENDING_BOTH_SIDES: "pending-both-sides",
  PENDING_THEIR_SIDE: "pending-their-side",
  FULFILLED: "fulfilled",
});

/**
 * A deal the matcher proposes between the user and another country.
 *
 * @typedef {object} DealProposal
 * @property {string} id - Identifier of the deal on the server.
 * @property {"import" | "export"} side - Whether the user imports or exports the product.
 * @property {string} countryName - The other side: the country the user imports from or exports to.
 * @property {string} productName - Name of the product.
 * @property {number} amount - Units of the product the deal moves.
 * @property {boolean} isConfirmedByYou - Whether the user has confirmed the deal.
 * @property {boolean} isConfirmedByThem - Whether the other country has confirmed the deal.
 */

/**
 * Returns the status of a deal from its two confirmations.
 *
 * @param {DealProposal} deal - The deal.
 * @returns {string} One of DEAL_STATUSES.
 */
export function getDealStatus({ isConfirmedByYou, isConfirmedByThem }) {
  if (isConfirmedByYou && isConfirmedByThem) {
    return DEAL_STATUSES.FULFILLED;
  }
  if (isConfirmedByYou) {
    return DEAL_STATUSES.PENDING_THEIR_SIDE;
  }
  if (isConfirmedByThem) {
    return DEAL_STATUSES.PENDING_YOUR_SIDE;
  }
  return DEAL_STATUSES.PENDING_BOTH_SIDES;
}

/**
 * Returns whether the deal still waits for the user's confirmation.
 *
 * @param {DealProposal} deal - The deal.
 * @returns {boolean} True until the user confirms it.
 */
export function needsYourConfirmation(deal) {
  return !deal.isConfirmedByYou;
}

/**
 * Returns whether the deal can still be rejected: until both sides have confirmed it.
 *
 * @param {DealProposal} deal - The deal.
 * @returns {boolean} True unless the deal is fulfilled.
 */
export function canBeRejected(deal) {
  return getDealStatus(deal) !== DEAL_STATUSES.FULFILLED;
}

/**
 * Returns a copy of the deal that the user has confirmed.
 *
 * @param {DealProposal} deal - The deal.
 * @returns {DealProposal} The confirmed deal.
 */
export function withYourConfirmation(deal) {
  return Object.freeze({ ...deal, isConfirmedByYou: true });
}

/**
 * The matcher states of a deal that the pages show; rejected and expired deals are left out.
 *
 * @type {ReadonlySet<string>}
 */
const SHOWN_SERVER_STATUSES = new Set(["proposed", "approved"]);

/**
 * Names that turn the server's ids into what the pages show.
 *
 * @typedef {object} DealNames
 * @property {string} countryId - The user's country.
 * @property {ReadonlyArray<{id: string, name: string}>} products - Every product.
 * @property {ReadonlyArray<{id: string, name: string}>} countries - Every country.
 */

/**
 * Turns the matcher's deals into the deal proposals the pages show, from the user's side.
 *
 * @param {ReadonlyArray<object>} deals - Deals in the matcher's Deal shape, in which the user's country is one side.
 * @param {DealNames} names - The user's country and the names of every product and country.
 * @returns {DealProposal[]} The proposed and approved deals.
 */
export function toDealProposals(deals, { countryId, products, countries }) {
  const productNames = new Map(products.map((product) => [product.id, product.name]));
  const countryNames = new Map(countries.map((country) => [country.id, country.name]));
  return deals
    .filter((deal) => SHOWN_SERVER_STATUSES.has(deal.status))
    .map((deal) => {
      const isImport = deal.importerId === countryId;
      return Object.freeze({
        id: deal.id,
        side: isImport ? DEAL_SIDES.IMPORT : DEAL_SIDES.EXPORT,
        countryName: countryNames.get(isImport ? deal.exporterId : deal.importerId),
        productName: productNames.get(deal.productId),
        amount: deal.amount,
        isConfirmedByYou: isImport ? deal.importerApproved : deal.exporterApproved,
        isConfirmedByThem: isImport ? deal.exporterApproved : deal.importerApproved,
      });
    });
}
