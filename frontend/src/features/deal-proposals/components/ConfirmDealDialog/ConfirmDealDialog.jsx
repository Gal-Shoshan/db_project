/**
 * @file Window that asks the user to confirm a deal proposal, with Cancel and Confirm buttons.
 */

import Button from "@/components/Button/Button.jsx";
import Dialog from "@/components/Dialog/Dialog.jsx";
import { describeDealTerms } from "@/features/deal-proposals/dealProposalsConfig.js";

/**
 * Returns what happens to the deal once the user confirms it.
 *
 * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal} deal - The deal.
 * @returns {string} The outcome.
 */
const describeOutcome = (deal) =>
  deal.isConfirmedByThem
    ? `${deal.countryName} has already confirmed, so the deal will be fulfilled.`
    : `The deal will be fulfilled once ${deal.countryName} confirms it too.`;

/**
 * Renders the confirmation window; it is open while a deal is given.
 *
 * Closing the window in any other way, such as with Escape, cancels.
 *
 * @param {object} props - Dialog props.
 * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal | null} props.deal - Deal to confirm, or null when the window is closed.
 * @param {function(): void} props.onCancel - Called when the user cancels.
 * @param {function(object): void} props.onConfirm - Called with the deal when the user confirms it.
 * @returns {JSX.Element} The confirmation window.
 */
export default function ConfirmDealDialog({ deal, onCancel, onConfirm }) {
  const actions = (
    <>
      <Button variant="secondary" onClick={onCancel}>
        Cancel
      </Button>
      <Button onClick={() => onConfirm(deal)}>Confirm</Button>
    </>
  );

  return (
    <Dialog isOpen={deal !== null} title="Confirm this deal?" onClose={onCancel} actions={actions}>
      {deal && (
        <p>
          You will {describeDealTerms(deal)}. {describeOutcome(deal)}
        </p>
      )}
    </Dialog>
  );
}
