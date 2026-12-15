/**
 * @file Export Availability page of the Export mode: the products the user can export, with filters, sorting and setting the amount offered.
 */

import { useEffect, useState } from "react";
import AmountProgress from "@/components/AmountProgress/AmountProgress.jsx";
import LoadState from "@/components/LoadState/LoadState.jsx";
import PageTitle from "@/components/PageTitle/PageTitle.jsx";
import OfferExportDialog from "@/features/export-availability/components/OfferExportDialog/OfferExportDialog.jsx";
import {
  EXPORT_AVAILABILITY_LIST_QUERY,
  EXPORT_AVAILABILITY_LIST_SETTINGS,
} from "@/features/export-availability/exportAvailabilityConfig.js";
import { searchExportAvailability } from "@/features/export-availability/searchExportAvailability.js";
import { useExportAvailability } from "@/features/export-availability/useExportAvailability.js";
import NoOrdersMessage from "@/features/orders/components/NoOrdersMessage/NoOrdersMessage.jsx";
import OrderCountSummary from "@/features/orders/components/OrderCountSummary/OrderCountSummary.jsx";
import OrderNotice from "@/features/orders/components/OrderNotice/OrderNotice.jsx";
import TradeListControls from "@/features/trade-lists/components/TradeListControls/TradeListControls.jsx";
import TradeTable from "@/features/trade-lists/components/TradeTable/TradeTable.jsx";
import { NO_TRADE_LIST_FILTERS } from "@/features/trade-lists/tradeListQuery.js";
import { useTradeListQuery } from "@/features/trade-lists/useTradeListQuery.js";
import { formatCount } from "@/utils/formatters.js";
import styles from "./ExportAvailabilityPage.module.css";

/**
 * Amount columns of the table; the available and offered amounts show how much of them buyers have ordered.
 *
 * @type {ReadonlyArray<import("@/features/trade-lists/components/TradeTable/TradeTable.jsx").TradeTableColumn>}
 */
const COLUMNS = Object.freeze([
  {
    label: "Available amount",
    render: (item) => (
      <AmountProgress amount={item.availableAmount} reachedAmount={item.orderedAmount} reachedWord="ordered" />
    ),
  },
  { label: "Recommended amount", render: (item) => formatCount(item.recommendedAmount) },
  {
    label: "Offered amount",
    render: (item) => (
      <AmountProgress amount={item.offeredAmount} reachedAmount={item.orderedAmount} reachedWord="ordered" />
    ),
  },
  { label: "Ordered amount", render: (item) => formatCount(item.orderedAmount) },
]);

/**
 * Returns the notice shown after the amount offered is set.
 *
 * @param {import("@/features/export-availability/exportAvailability.js").ExportAvailability} item - The product before the change.
 * @param {number} offeredAmount - The new amount offered.
 * @returns {string} The notice text.
 */
const describeOffer = (item, offeredAmount) =>
  `Offered amount of ${item.productName} is now ${formatCount(offeredAmount)} (was ${formatCount(item.offeredAmount)}).`;

/**
 * Renders the Filters and Sort by bar, then the table of products the user can export, with the window that sets the amount offered of one.
 *
 * The list loads from the server each time the page opens. The filters and
 * sort order live in the URL, so Back and Forward step through them. Each
 * row's Offer button opens the Set offer window, whose ruler sets the row's
 * offered amount, up or down to the ordered amount; the server changes the
 * offers and a notice reports the change or why it failed.
 *
 * @returns {JSX.Element} The Export Availability page.
 */
export default function ExportAvailabilityPage() {
  const { query, updateQuery } = useTradeListQuery(EXPORT_AVAILABILITY_LIST_QUERY);
  const { items, hasData, status, errorMessage, reload, setOfferedAmount } = useExportAvailability();
  const [itemToOffer, setItemToOffer] = useState(null);
  const [notice, setNotice] = useState(null);
  const shownItems = searchExportAvailability(items, query);

  useEffect(() => {
    reload();
  }, [reload]);

  /**
   * Offers the extra amount, closes the Set offer window and reports the change or the error.
   *
   * @param {import("@/features/export-availability/exportAvailability.js").ExportAvailability} item - The product.
   * @param {number} offeredAmount - The new amount offered.
   */
  const makeOffer = async (item, offeredAmount) => {
    setItemToOffer(null);
    try {
      const newOfferedAmount = await setOfferedAmount(item, offeredAmount);
      setNotice(describeOffer(item, newOfferedAmount));
    } catch (error) {
      setNotice(`The amount offered of ${item.productName} was not changed: ${error.message}`);
    }
  };

  return (
    <div className={styles.page}>
      <PageTitle title="Export Availability" visuallyHidden />
      <TradeListControls query={query} onChange={updateQuery} settings={EXPORT_AVAILABILITY_LIST_SETTINGS} />
      <LoadState status={status} hasData={hasData} errorMessage={errorMessage} onRetry={reload}>
        <OrderCountSummary
          shownCount={shownItems.length}
          totalCount={items.length}
          singular="product"
          plural="products"
        />
        <OrderNotice message={notice} />
        {shownItems.length > 0 ? (
          <TradeTable
            items={shownItems}
            caption="Products you can export"
            columns={COLUMNS}
            actionLabel="Offer"
            onAction={setItemToOffer}
          />
        ) : (
          <NoOrdersMessage
            title="No products match your filters."
            text="Try other filters, or clear them to see every product."
            onClearFilters={() => updateQuery(NO_TRADE_LIST_FILTERS)}
          />
        )}
      </LoadState>
      <OfferExportDialog item={itemToOffer} onClose={() => setItemToOffer(null)} onOffer={makeOffer} />
    </div>
  );
}
