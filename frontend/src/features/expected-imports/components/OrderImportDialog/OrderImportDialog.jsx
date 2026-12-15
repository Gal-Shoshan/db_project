/**
 * @file Window that sets the amount ordered of an expected import on a logarithmic ruler, with Cancel and Set order buttons.
 */

import AmountDialog from "@/components/AmountDialog/AmountDialog.jsx";
import { MAX_ORDERED_AMOUNT, getMinimumOrderedAmount } from "@/features/expected-imports/expectedImports.js";
import { formatCount } from "@/utils/formatters.js";

/**
 * Returns what the Set order window shows for an expected import, or null when the window is closed.
 *
 * The ruler runs from the amount received, which approved deals closed, up
 * to MAX_ORDERED_AMOUNT. It is logarithmic, so small and very large amounts
 * can both be reached by dragging.
 *
 * @param {import("@/features/expected-imports/expectedImports.js").ExpectedImport | null} expectedImport - The expected import.
 * @returns {import("@/components/AmountDialog/AmountDialog.jsx").AmountRequest | null} The window's request.
 */
function toOrderRequest(expectedImport) {
  if (expectedImport === null) {
    return null;
  }
  const minAmount = getMinimumOrderedAmount(expectedImport);
  return {
    key: expectedImport.id,
    productName: expectedImport.productName,
    facts: [
      { label: "Recommended amount", amount: expectedImport.recommendedAmount },
      { label: "Amount received", amount: expectedImport.receivedAmount },
    ],
    currentAmount: expectedImport.orderedAmount,
    range: {
      min: minAmount,
      max: MAX_ORDERED_AMOUNT,
      scale: "log",
      belowMinMessage: `The amount can't be lower than the amount received (${formatCount(minAmount)}).`,
    },
    hint: `From the amount received (${formatCount(minAmount)}) up to ${formatCount(MAX_ORDERED_AMOUNT)}.`,
  };
}

/**
 * Renders the Set order window; it is open while an expected import is given, and its ruler starts at the current amount ordered.
 *
 * @param {object} props - Dialog props.
 * @param {import("@/features/expected-imports/expectedImports.js").ExpectedImport | null} props.expectedImport - The expected import, or null when the window is closed.
 * @param {function(): void} props.onClose - Called when the window closes without a change.
 * @param {function(object, number): void} props.onOrder - Called with the expected import and the new amount ordered.
 * @returns {JSX.Element} The Set order window.
 */
export default function OrderImportDialog({ expectedImport, onClose, onOrder }) {
  return (
    <AmountDialog
      request={toOrderRequest(expectedImport)}
      title="Set order"
      rulerLabel="Amount ordered"
      submitLabel="Set order"
      onClose={onClose}
      onSubmit={(amount) => onOrder(expectedImport, amount)}
    />
  );
}
