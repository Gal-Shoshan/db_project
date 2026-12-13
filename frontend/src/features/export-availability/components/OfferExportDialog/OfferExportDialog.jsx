/**
 * @file Window that sets the amount offered of a product to export on a ruler, with Cancel and Set offer buttons.
 */

import AmountDialog from "@/components/AmountDialog/AmountDialog.jsx";
import { formatCount } from "@/utils/formatters.js";

/**
 * Returns what the Set offer window shows for a product, or null when the window is closed.
 *
 * The ruler runs from the amount ordered, since an offer cannot be smaller
 * than what buyers already ordered, up to the available amount.
 *
 * @param {import("@/features/export-availability/exportAvailability.js").ExportAvailability | null} item - The product.
 * @returns {import("@/components/AmountDialog/AmountDialog.jsx").AmountRequest | null} The window's request.
 */
function toOfferRequest(item) {
  if (item === null) {
    return null;
  }
  return {
    key: item.id,
    productName: item.productName,
    facts: [
      { label: "Available amount", amount: item.availableAmount },
      { label: "Ordered amount", amount: item.orderedAmount },
    ],
    currentAmount: item.offeredAmount,
    range: { min: item.orderedAmount, max: item.availableAmount, scale: "linear" },
    hint: `From the amount ordered (${formatCount(item.orderedAmount)}) up to the available amount (${formatCount(item.availableAmount)}).`,
  };
}

/**
 * Renders the Set offer window; it is open while a product is given, and its ruler starts at the current amount offered.
 *
 * @param {object} props - Dialog props.
 * @param {import("@/features/export-availability/exportAvailability.js").ExportAvailability | null} props.item - The product, or null when the window is closed.
 * @param {function(): void} props.onClose - Called when the window closes without a change.
 * @param {function(object, number): void} props.onOffer - Called with the product and the new amount offered.
 * @returns {JSX.Element} The Set offer window.
 */
export default function OfferExportDialog({ item, onClose, onOffer }) {
  return (
    <AmountDialog
      request={toOfferRequest(item)}
      title="Set offer"
      rulerLabel="Offered amount"
      submitLabel="Set offer"
      onClose={onClose}
      onSubmit={(amount) => onOffer(item, amount)}
    />
  );
}
