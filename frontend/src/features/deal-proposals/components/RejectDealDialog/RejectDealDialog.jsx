/**
 * @file Window that asks the user to reject a deal proposal, with Cancel and Reject buttons.
 */

import Button from "@/components/Button/Button.jsx";
import Dialog from "@/components/Dialog/Dialog.jsx";
import { describeDealTerms } from "@/features/deal-proposals/dealProposalsConfig.js";

/**
 * Renders the rejection window; it is open while a deal is given.
 *
 * Closing the window in any other way, such as with Escape, cancels.
 *
 * @param {object} props - Dialog props.
 * @param {import("@/features/deal-proposals/dealProposals.js").DealProposal | null} props.deal - Deal to reject, or null when the window is closed.
 * @param {function(): void} props.onCancel - Called when the user cancels.
 * @param {function(object): void} props.onReject - Called with the deal when the user rejects it.
 * @returns {JSX.Element} The rejection window.
 */
export default function RejectDealDialog({ deal, onCancel, onReject }) {
  const actions = (
    <>
      <Button variant="secondary" onClick={onCancel}>
        Cancel
      </Button>
      <Button variant="danger" onClick={() => onReject(deal)}>
        Reject
      </Button>
    </>
  );

  return (
    <Dialog isOpen={deal !== null} title="Reject this deal?" onClose={onCancel} actions={actions}>
      {deal && (
        <p>
          The deal to {describeDealTerms(deal)} will be cancelled for you and for {deal.countryName}, and the matcher
          will not propose it again.
        </p>
      )}
    </Dialog>
  );
}
