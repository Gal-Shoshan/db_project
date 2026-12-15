/**
 * @file Expected Import page of the Import mode: the products the user expects to import, with filters, sorting and setting the amount ordered.
 */

import { useEffect, useState } from "react";
import AmountProgress from "@/components/AmountProgress/AmountProgress.jsx";
import LoadState from "@/components/LoadState/LoadState.jsx";
import PageTitle from "@/components/PageTitle/PageTitle.jsx";
import OrderImportDialog from "@/features/expected-imports/components/OrderImportDialog/OrderImportDialog.jsx";
import {
  EXPECTED_IMPORT_LIST_QUERY,
  EXPECTED_IMPORT_LIST_SETTINGS,
} from "@/features/expected-imports/expectedImportsConfig.js";
import { searchExpectedImports } from "@/features/expected-imports/searchExpectedImports.js";
import { useExpectedImports } from "@/features/expected-imports/useExpectedImports.js";
import NoOrdersMessage from "@/features/orders/components/NoOrdersMessage/NoOrdersMessage.jsx";
import OrderCountSummary from "@/features/orders/components/OrderCountSummary/OrderCountSummary.jsx";
import OrderNotice from "@/features/orders/components/OrderNotice/OrderNotice.jsx";
import TradeListControls from "@/features/trade-lists/components/TradeListControls/TradeListControls.jsx";
import TradeTable from "@/features/trade-lists/components/TradeTable/TradeTable.jsx";
import { NO_TRADE_LIST_FILTERS } from "@/features/trade-lists/tradeListQuery.js";
import { useTradeListQuery } from "@/features/trade-lists/useTradeListQuery.js";
import { formatCount } from "@/utils/formatters.js";
import styles from "./ExpectedImportPage.module.css";

/**
 * Amount columns of the table; the recommended and ordered amounts show how much of them has been received.
 *
 * @type {ReadonlyArray<import("@/features/trade-lists/components/TradeTable/TradeTable.jsx").TradeTableColumn>}
 */
const COLUMNS = Object.freeze([
  {
    label: "Recommended amount",
    render: (item) => (
      <AmountProgress amount={item.recommendedAmount} reachedAmount={item.receivedAmount} reachedWord="received" />
    ),
  },
  {
    label: "Amount ordered",
    render: (item) => (
      <AmountProgress amount={item.orderedAmount} reachedAmount={item.receivedAmount} reachedWord="received" />
    ),
  },
  { label: "Amount received", render: (item) => formatCount(item.receivedAmount) },
]);

/**
 * Returns the notice shown after the amount ordered is set.
 *
 * @param {import("@/features/expected-imports/expectedImports.js").ExpectedImport} expectedImport - The expected import before the change.
 * @param {number} orderedAmount - The new amount ordered.
 * @returns {string} The notice text.
 */
const describeOrder = (expectedImport, orderedAmount) =>
  `Amount ordered of ${expectedImport.productName} is now ${formatCount(orderedAmount)} ` +
  `(was ${formatCount(expectedImport.orderedAmount)}).`;

/**
 * Renders the Filters and Sort by bar, then the table of expected imports, with the window that sets the amount ordered of one.
 *
 * The list loads from the server each time the page opens. The filters and
 * sort order live in the URL, so Back and Forward step through them. Each
 * row's Order button opens the Set order window, whose ruler sets the row's
 * amount ordered, up or down to the amount received; the server changes the
 * orders and a notice reports the change or why it failed.
 *
 * @returns {JSX.Element} The Expected Import page.
 */
export default function ExpectedImportPage() {
  const { query, updateQuery } = useTradeListQuery(EXPECTED_IMPORT_LIST_QUERY);
  const { expectedImports, hasData, status, errorMessage, reload, setOrderedAmount } = useExpectedImports();
  const [importToOrder, setImportToOrder] = useState(null);
  const [notice, setNotice] = useState(null);
  const shownImports = searchExpectedImports(expectedImports, query);

  useEffect(() => {
    reload();
  }, [reload]);

  /**
   * Orders the extra amount, closes the Set order window and reports the change or the error.
   *
   * @param {import("@/features/expected-imports/expectedImports.js").ExpectedImport} expectedImport - The expected import.
   * @param {number} orderedAmount - The new amount ordered.
   */
  const placeOrder = async (expectedImport, orderedAmount) => {
    setImportToOrder(null);
    try {
      const newOrderedAmount = await setOrderedAmount(expectedImport, orderedAmount);
      setNotice(describeOrder(expectedImport, newOrderedAmount));
    } catch (error) {
      setNotice(`The amount ordered of ${expectedImport.productName} was not changed: ${error.message}`);
    }
  };

  return (
    <div className={styles.page}>
      <PageTitle title="Expected Import" visuallyHidden />
      <TradeListControls query={query} onChange={updateQuery} settings={EXPECTED_IMPORT_LIST_SETTINGS} />
      <LoadState status={status} hasData={hasData} errorMessage={errorMessage} onRetry={reload}>
        <OrderCountSummary
          shownCount={shownImports.length}
          totalCount={expectedImports.length}
          singular="product"
          plural="products"
        />
        <OrderNotice message={notice} />
        {shownImports.length > 0 ? (
          <TradeTable
            items={shownImports}
            caption="Products you expect to import"
            columns={COLUMNS}
            actionLabel="Order"
            onAction={setImportToOrder}
          />
        ) : (
          <NoOrdersMessage
            title="No products match your filters."
            text="Try other filters, or clear them to see every product."
            onClearFilters={() => updateQuery(NO_TRADE_LIST_FILTERS)}
          />
        )}
      </LoadState>
      <OrderImportDialog expectedImport={importToOrder} onClose={() => setImportToOrder(null)} onOrder={placeOrder} />
    </div>
  );
}
