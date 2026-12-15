/**
 * @file Provider that holds the signed-in country's expected imports, loaded from the server.
 */

import { useCallback, useMemo } from "react";
import { fetchExpectedImports, setOrderTotal } from "@/api/serverApi.js";
import { useAuth } from "@/auth/useAuth.js";
import { useServerData } from "@/hooks/useServerData.js";
import { withOrderedAmount } from "./expectedImports.js";
import { ExpectedImportsContext } from "./ExpectedImportsContext.js";

const NO_EXPECTED_IMPORTS = Object.freeze([]);

/**
 * Provides the expected imports, their load state and the setOrderedAmount action to everything inside it.
 *
 * Nothing loads until a page calls reload, so the Expected Import page shows
 * fresh amounts each time it opens.
 *
 * @param {object} props - Provider props.
 * @param {import("react").ReactNode} props.children - The part of the app that can use the expected imports.
 * @returns {JSX.Element} The provider.
 */
export default function ExpectedImportsProvider({ children }) {
  const { user } = useAuth();
  const { countryId } = user;
  const loadExpectedImports = useCallback(() => fetchExpectedImports(countryId), [countryId]);
  const { data, status, errorMessage, reload } = useServerData(loadExpectedImports);

  /**
   * Sets the amount ordered of one expected import on the server, raising or lowering it, then loads the list again.
   *
   * The amount is kept no lower than the amount received; the server checks
   * that too, and lowering cancels deal proposals that are not yet approved.
   *
   * @param {import("./expectedImports.js").ExpectedImport} expectedImport - The expected import.
   * @param {number} orderedAmount - The new amount ordered.
   * @returns {Promise<number>} The amount ordered after the change.
   * @throws {import("@/api/serverApi.js").ServerApiError} If the server refuses the change.
   */
  const setOrderedAmount = useCallback(
    async (expectedImport, orderedAmount) => {
      const newOrderedAmount = withOrderedAmount(expectedImport, orderedAmount).orderedAmount;
      if (newOrderedAmount === expectedImport.orderedAmount) {
        return newOrderedAmount;
      }
      const total = await setOrderTotal({ countryId, productId: expectedImport.productId, amount: newOrderedAmount });
      await reload();
      return total.amount;
    },
    [countryId, reload],
  );

  const state = useMemo(
    () => ({
      expectedImports: data ?? NO_EXPECTED_IMPORTS,
      hasData: data !== null,
      status,
      errorMessage,
      reload,
      setOrderedAmount,
    }),
    [data, status, errorMessage, reload, setOrderedAmount],
  );

  return <ExpectedImportsContext value={state}>{children}</ExpectedImportsContext>;
}
