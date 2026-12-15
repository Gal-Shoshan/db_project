/**
 * @file Table of deal proposals: the other country, product, amount and status of each deal, and its Confirm and Reject buttons.
 */

import { canBeRejected, getDealStatus, needsYourConfirmation } from "@/features/deal-proposals/dealProposals.js";
import { getDealStatusLabel } from "@/features/deal-proposals/dealProposalsConfig.js";
import { formatCount } from "@/utils/formatters.js";
import styles from "./DealProposalsTable.module.css";

/**
 * Renders the Confirm button of a deal; once the user has confirmed, it reads Confirmed and cannot be pressed.
 *
 * @param {object} props - Button props.
 * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal} props.deal - The deal.
 * @param {function(object): void} props.onConfirm - Called with the deal when the button is pressed.
 * @returns {JSX.Element} The button.
 */
function ConfirmButton({ deal, onConfirm }) {
  const canConfirm = needsYourConfirmation(deal);
  return (
    <button type="button" className={styles.confirmButton} disabled={!canConfirm} onClick={() => onConfirm(deal)}>
      {canConfirm ? "Confirm" : "Confirmed"}{" "}
      <span className="visually-hidden">
        deal for {deal.productName} with {deal.countryName}
      </span>
    </button>
  );
}

/**
 * Renders the Reject button of a deal that both sides have not yet confirmed.
 *
 * @param {object} props - Button props.
 * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal} props.deal - The deal.
 * @param {function(object): void} props.onReject - Called with the deal when the button is pressed.
 * @returns {JSX.Element} The button.
 */
function RejectButton({ deal, onReject }) {
  return (
    <button type="button" className={`${styles.confirmButton} ${styles.rejectButton}`} onClick={() => onReject(deal)}>
      Reject{" "}
      <span className="visually-hidden">
        deal for {deal.productName} with {deal.countryName}
      </span>
    </button>
  );
}

/**
 * Renders one deal.
 *
 * @param {object} props - Row props.
 * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal} props.deal - The deal.
 * @param {function(object): void} props.onConfirm - Called with the deal when its Confirm button is pressed.
 * @param {function(object): void} props.onReject - Called with the deal when its Reject button is pressed.
 * @returns {JSX.Element} The table row.
 */
function DealRow({ deal, onConfirm, onReject }) {
  const status = getDealStatus(deal);
  return (
    <tr>
      <td>{deal.countryName}</td>
      <th scope="row" className={styles.product}>
        {deal.productName}
      </th>
      <td className={styles.number}>{formatCount(deal.amount)}</td>
      <td>
        <span className={[styles.status, styles[status]].filter(Boolean).join(" ")}>{getDealStatusLabel(status)}</span>
      </td>
      <td className={styles.actionCell}>
        <div className={styles.actions}>
          <ConfirmButton deal={deal} onConfirm={onConfirm} />
          {canBeRejected(deal) && <RejectButton deal={deal} onReject={onReject} />}
        </div>
      </td>
    </tr>
  );
}

/**
 * Renders the table with the country, Product, Amount, Status and Confirm columns; the Confirm column also holds the Reject button.
 *
 * @param {object} props - Table props.
 * @param {ReadonlyArray<import("@/features/deal-proposals/dealProposals.js").DealProposal>} props.deals - Deals in display order.
 * @param {import("@/features/deal-proposals/dealProposalsConfig.js").DealSideSettings} props.sideSettings - The side, for the country heading and the caption.
 * @param {function(object): void} props.onConfirm - Called with a deal when its Confirm button is pressed.
 * @param {function(object): void} props.onReject - Called with a deal when its Reject button is pressed.
 * @returns {JSX.Element} The table.
 */
export default function DealProposalsTable({ deals, sideSettings, onConfirm, onReject }) {
  return (
    <div className={styles.scroller}>
      <table className={styles.table}>
        <caption className="visually-hidden">{sideSettings.caption}</caption>
        <thead>
          <tr>
            <th scope="col">{sideSettings.countryColumnLabel}</th>
            <th scope="col">Product</th>
            <th scope="col" className={styles.number}>
              Amount
            </th>
            <th scope="col">Status</th>
            <th scope="col" className={styles.actionCell}>
              Confirm
            </th>
          </tr>
        </thead>
        <tbody>
          {deals.map((deal) => (
            <DealRow key={deal.id} deal={deal} onConfirm={onConfirm} onReject={onReject} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
