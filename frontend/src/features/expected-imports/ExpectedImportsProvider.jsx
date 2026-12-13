/**
 * @file Provider that holds the signed-in user's expected imports for the personal area.
 *
 * The list starts as the sample expected imports and lives in memory, so
 * amounts ordered set on the Expected Import page stay while the user moves
 * between pages and modes, and the list starts over at the next sign-in.
 * Orders are local for now; no server is told.
 */

import { useCallback, useMemo, useState } from "react";
import { withOrderedAmount } from "./expectedImports.js";
import { ExpectedImportsContext } from "./ExpectedImportsContext.js";
import { SAMPLE_EXPECTED_IMPORTS } from "./sampleExpectedImports.js";

/**
 * Provides the expected imports and the setOrderedAmount action to everything inside it.
 *
 * @param {object} props - Provider props.
 * @param {import("react").ReactNode} props.children - The part of the app that can use the expected imports.
 * @returns {JSX.Element} The provider.
 */
export default function ExpectedImportsProvider({ children }) {
  const [expectedImports, setExpectedImports] = useState(SAMPLE_EXPECTED_IMPORTS);

  /**
   * Sets the amount ordered of one expected import, kept within its allowed range; does nothing for an unknown code.
   *
   * @param {string} expectedImportId - Expected import code, for example "EI001".
   * @param {number} orderedAmount - The new amount ordered.
   */
  const setOrderedAmount = useCallback((expectedImportId, orderedAmount) => {
    setExpectedImports((currentImports) =>
      currentImports.map((expectedImport) =>
        expectedImport.id === expectedImportId ? withOrderedAmount(expectedImport, orderedAmount) : expectedImport,
      ),
    );
  }, []);

  const state = useMemo(() => ({ expectedImports, setOrderedAmount }), [expectedImports, setOrderedAmount]);

  return <ExpectedImportsContext value={state}>{children}</ExpectedImportsContext>;
}
