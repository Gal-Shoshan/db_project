/**
 * @file Fixed settings of the Deal Proposals lists: what each side calls its deals, the status labels and the sort orders.
 */

import { formatCount } from "@/utils/formatters.js";
import { DEAL_SIDES, DEAL_STATUSES } from "./dealProposals.js";

/**
 * How a side's Deal Proposals page names its deals.
 *
 * @typedef {object} DealSideSettings
 * @property {"import" | "export"} side - The side whose deals the page lists.
 * @property {string} countryColumnLabel - Heading of the country column, for example "Import from".
 * @property {string} caption - Name of the table for screen readers.
 * @property {string} verb - What the user does in the deal, for example "import".
 * @property {string} countryPreposition - Word between the product and the country, for example "from".
 */

/**
 * Settings of each side, by side.
 *
 * @type {Readonly<Record<"import" | "export", DealSideSettings>>}
 */
export const DEAL_SIDE_SETTINGS = Object.freeze({
  [DEAL_SIDES.IMPORT]: Object.freeze({
    side: DEAL_SIDES.IMPORT,
    countryColumnLabel: "Import from",
    caption: "Deals proposed for your imports",
    verb: "import",
    countryPreposition: "from",
  }),
  [DEAL_SIDES.EXPORT]: Object.freeze({
    side: DEAL_SIDES.EXPORT,
    countryColumnLabel: "Export to",
    caption: "Deals proposed for your exports",
    verb: "export",
    countryPreposition: "to",
  }),
});

/**
 * Returns what the user does in a deal, as words that follow "You", for example "import 60 of Rice from Brazil".
 *
 * @param {import("./dealProposals.js").DealProposal} deal - The deal.
 * @returns {string} The deal's terms.
 */
export function describeDealTerms(deal) {
  const { verb, countryPreposition } = DEAL_SIDE_SETTINGS[deal.side];
  return `${verb} ${formatCount(deal.amount)} of ${deal.productName} ${countryPreposition} ${deal.countryName}`;
}

/**
 * Statuses with their labels, in display order.
 *
 * @type {ReadonlyArray<{id: string, label: string}>}
 */
export const DEAL_STATUS_CHOICES = Object.freeze([
  { id: DEAL_STATUSES.PENDING_YOUR_SIDE, label: "Pending on your side" },
  { id: DEAL_STATUSES.PENDING_BOTH_SIDES, label: "Pending on both sides" },
  { id: DEAL_STATUSES.PENDING_THEIR_SIDE, label: "Pending on their side" },
  { id: DEAL_STATUSES.FULFILLED, label: "Fulfilled" },
]);

const STATUS_LABELS = new Map(DEAL_STATUS_CHOICES.map((choice) => [choice.id, choice.label]));

/**
 * Returns the label of a status.
 *
 * @param {string} status - One of DEAL_STATUSES.
 * @returns {string} The label, for example "Fulfilled".
 */
export function getDealStatusLabel(status) {
  return STATUS_LABELS.get(status);
}

/**
 * Sort orders, in display order; the first one is the default.
 *
 * @type {ReadonlyArray<{id: string, label: string}>}
 */
export const DEAL_SORT_OPTIONS = Object.freeze([
  { id: "status", label: "Status: Pending on Your Side First" },
  { id: "amount-desc", label: "Amount: Most First" },
  { id: "amount-asc", label: "Amount: Least First" },
  { id: "product-asc", label: "Product Name: A to Z" },
  { id: "country-asc", label: "Country: A to Z" },
]);

/** Sort order used when none is chosen. */
export const DEFAULT_DEAL_SORT = DEAL_SORT_OPTIONS[0].id;
