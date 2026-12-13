/**
 * @file Provider that holds the products the signed-in user can export, for the personal area.
 *
 * The list starts as the sample products and lives in memory, so amounts offered
 * set on the Export Availability page stay while the user moves between pages
 * and modes, and the list starts over at the next sign-in. Offers are local
 * for now; no server is told.
 */

import { useCallback, useMemo, useState } from "react";
import { withOfferedAmount } from "./exportAvailability.js";
import { ExportAvailabilityContext } from "./ExportAvailabilityContext.js";
import { SAMPLE_EXPORT_AVAILABILITY } from "./sampleExportAvailability.js";

/**
 * Provides the products the user can export and the setOfferedAmount action to everything inside it.
 *
 * @param {object} props - Provider props.
 * @param {import("react").ReactNode} props.children - The part of the app that can use the products.
 * @returns {JSX.Element} The provider.
 */
export default function ExportAvailabilityProvider({ children }) {
  const [items, setItems] = useState(SAMPLE_EXPORT_AVAILABILITY);

  /**
   * Sets the amount offered of one product, kept within its allowed range; does nothing for an unknown code.
   *
   * @param {string} itemId - Product code, for example "EA001".
   * @param {number} offeredAmount - The new amount offered.
   */
  const setOfferedAmount = useCallback((itemId, offeredAmount) => {
    setItems((currentItems) =>
      currentItems.map((item) => (item.id === itemId ? withOfferedAmount(item, offeredAmount) : item)),
    );
  }, []);

  const state = useMemo(() => ({ items, setOfferedAmount }), [items, setOfferedAmount]);

  return <ExportAvailabilityContext value={state}>{children}</ExportAvailabilityContext>;
}
