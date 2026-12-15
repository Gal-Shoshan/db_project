/**
 * @file Provider that holds the products the signed-in country can export, loaded from the server.
 */

import { useCallback, useMemo } from "react";
import { fetchExportAvailability, setOfferTotal } from "@/api/serverApi.js";
import { useAuth } from "@/auth/useAuth.js";
import { useServerData } from "@/hooks/useServerData.js";
import { withOfferedAmount } from "./exportAvailability.js";
import { ExportAvailabilityContext } from "./ExportAvailabilityContext.js";

const NO_ITEMS = Object.freeze([]);

/**
 * Provides the products the country can export, their load state and the setOfferedAmount action to everything inside it.
 *
 * Nothing loads until a page calls reload, so the Export Availability page
 * shows fresh amounts each time it opens.
 *
 * @param {object} props - Provider props.
 * @param {import("react").ReactNode} props.children - The part of the app that can use the products.
 * @returns {JSX.Element} The provider.
 */
export default function ExportAvailabilityProvider({ children }) {
  const { user } = useAuth();
  const { countryId } = user;
  const loadItems = useCallback(() => fetchExportAvailability(countryId), [countryId]);
  const { data, status, errorMessage, reload } = useServerData(loadItems);

  /**
   * Sets the amount offered of one product on the server, raising or lowering it, then loads the list again.
   *
   * The amount is kept no lower than the ordered amount; the server checks
   * that too, and lowering cancels deal proposals that are not yet approved.
   *
   * @param {import("./exportAvailability.js").ExportAvailability} item - The product.
   * @param {number} offeredAmount - The new amount offered.
   * @returns {Promise<number>} The amount offered after the change.
   * @throws {import("@/api/serverApi.js").ServerApiError} If the server refuses the change.
   */
  const setOfferedAmount = useCallback(
    async (item, offeredAmount) => {
      const newOfferedAmount = withOfferedAmount(item, offeredAmount).offeredAmount;
      if (newOfferedAmount === item.offeredAmount) {
        return newOfferedAmount;
      }
      const total = await setOfferTotal({ countryId, productId: item.productId, amount: newOfferedAmount });
      await reload();
      return total.amount;
    },
    [countryId, reload],
  );

  const state = useMemo(
    () => ({ items: data ?? NO_ITEMS, hasData: data !== null, status, errorMessage, reload, setOfferedAmount }),
    [data, status, errorMessage, reload, setOfferedAmount],
  );

  return <ExportAvailabilityContext value={state}>{children}</ExportAvailabilityContext>;
}
