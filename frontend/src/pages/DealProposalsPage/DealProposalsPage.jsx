/**
 * @file Deal Proposals page of the Import and Export modes: the deals proposed to the user on one side, with filters, sorting, confirming and rejecting.
 */

import { useEffect, useState } from "react";
import LoadState from "@/components/LoadState/LoadState.jsx";
import PageTitle from "@/components/PageTitle/PageTitle.jsx";
import ConfirmDealDialog from "@/features/deal-proposals/components/ConfirmDealDialog/ConfirmDealDialog.jsx";
import DealProposalControls from "@/features/deal-proposals/components/DealProposalControls/DealProposalControls.jsx";
import DealProposalsTable from "@/features/deal-proposals/components/DealProposalsTable/DealProposalsTable.jsx";
import RejectDealDialog from "@/features/deal-proposals/components/RejectDealDialog/RejectDealDialog.jsx";
import { NO_DEAL_FILTERS } from "@/features/deal-proposals/dealProposalQuery.js";
import { getDealStatus, withYourConfirmation } from "@/features/deal-proposals/dealProposals.js";
import {
  DEAL_SIDE_SETTINGS,
  describeDealTerms,
  getDealStatusLabel,
} from "@/features/deal-proposals/dealProposalsConfig.js";
import { listDealCountries, searchDealProposals } from "@/features/deal-proposals/searchDealProposals.js";
import { useDealProposalQuery } from "@/features/deal-proposals/useDealProposalQuery.js";
import { useDealProposals } from "@/features/deal-proposals/useDealProposals.js";
import NoOrdersMessage from "@/features/orders/components/NoOrdersMessage/NoOrdersMessage.jsx";
import OrderCountSummary from "@/features/orders/components/OrderCountSummary/OrderCountSummary.jsx";
import OrderNotice from "@/features/orders/components/OrderNotice/OrderNotice.jsx";
import styles from "./DealProposalsPage.module.css";

/**
 * Returns the notice shown after the user confirms a deal.
 *
 * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal} deal - The deal before it was confirmed.
 * @returns {string} The notice text.
 */
const describeConfirmation = (deal) => {
  const newStatusLabel = getDealStatusLabel(getDealStatus(withYourConfirmation(deal)));
  return `You confirmed the deal to ${describeDealTerms(deal)}. Its status is now: ${newStatusLabel}.`;
};

/**
 * Renders the Filters and Sort by bar, then the table of the side's deal proposals, with the windows that confirm or reject one.
 *
 * The deals load from the matcher each time the page opens. The filters and
 * sort order live in the URL, so Back and Forward step through them. Each
 * row's Confirm button opens a window that asks to confirm or cancel;
 * confirming approves the user's side on the server, and a notice reports the
 * deal's new status or why it failed. A deal the user already confirmed
 * cannot be confirmed again. Until both sides confirm, the Reject button
 * opens a window that asks to reject or cancel; rejecting deletes the deal
 * for both sides.
 *
 * @param {object} props - Page props.
 * @param {"import" | "export"} props.side - The side whose deals the page lists.
 * @returns {JSX.Element} The Deal Proposals page.
 */
export default function DealProposalsPage({ side }) {
  const sideSettings = DEAL_SIDE_SETTINGS[side];
  const { dealProposals, hasData, status, errorMessage, reload, confirmDeal, rejectDeal } = useDealProposals();
  const sideDeals = dealProposals.filter((deal) => deal.side === side);
  const countryNames = listDealCountries(sideDeals);
  const { query, updateQuery } = useDealProposalQuery(countryNames);
  const [dealToConfirm, setDealToConfirm] = useState(null);
  const [dealToReject, setDealToReject] = useState(null);
  const [notice, setNotice] = useState(null);
  const shownDeals = searchDealProposals(sideDeals, query);

  useEffect(() => {
    reload();
  }, [reload]);

  /**
   * Confirms the deal on the server, closes the window and reports the deal's new status or the error.
   *
   * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal} deal - The deal to confirm.
   */
  const confirm = async (deal) => {
    setDealToConfirm(null);
    try {
      await confirmDeal(deal);
      setNotice(describeConfirmation(deal));
    } catch (error) {
      setNotice(`The deal was not confirmed: ${error.message}`);
    }
  };

  /**
   * Rejects the deal on the server, closes the window and reports that it was removed, or the error.
   *
   * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal} deal - The deal to reject.
   */
  const reject = async (deal) => {
    setDealToReject(null);
    try {
      await rejectDeal(deal);
      setNotice(`You rejected the deal to ${describeDealTerms(deal)}. It was removed.`);
    } catch (error) {
      setNotice(`The deal was not rejected: ${error.message}`);
    }
  };

  return (
    <div className={styles.page}>
      <PageTitle title="Deal Proposals" visuallyHidden />
      <DealProposalControls
        query={query}
        onChange={updateQuery}
        countryNames={countryNames}
        countryLegend={sideSettings.countryColumnLabel}
      />
      <LoadState status={status} hasData={hasData} errorMessage={errorMessage} onRetry={reload}>
        <OrderCountSummary shownCount={shownDeals.length} totalCount={sideDeals.length} singular="deal" plural="deals" />
        <OrderNotice message={notice} />
        {shownDeals.length > 0 && (
          <DealProposalsTable
            deals={shownDeals}
            sideSettings={sideSettings}
            onConfirm={setDealToConfirm}
            onReject={setDealToReject}
          />
        )}
        {shownDeals.length === 0 && sideDeals.length === 0 && (
          <NoOrdersMessage title="No deals are proposed yet." text="Deals the matcher proposes to you appear here." />
        )}
        {shownDeals.length === 0 && sideDeals.length > 0 && (
          <NoOrdersMessage
            title="No deals match your filters."
            text="Try other filters, or clear them to see every deal."
            onClearFilters={() => updateQuery(NO_DEAL_FILTERS)}
          />
        )}
      </LoadState>
      <ConfirmDealDialog deal={dealToConfirm} onCancel={() => setDealToConfirm(null)} onConfirm={confirm} />
      <RejectDealDialog deal={dealToReject} onCancel={() => setDealToReject(null)} onReject={reject} />
    </div>
  );
}
