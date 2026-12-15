/**
 * @file Provider that holds the signed-in country's deal proposals, loaded from the matcher on the server.
 */

import { useCallback, useMemo } from "react";
import { approveDeal, fetchCountries, fetchDeals, fetchProducts, rejectDeal as rejectDealOnServer } from "@/api/serverApi.js";
import { useAuth } from "@/auth/useAuth.js";
import { useServerData } from "@/hooks/useServerData.js";
import { toDealProposals } from "./dealProposals.js";
import { DealProposalsContext } from "./DealProposalsContext.js";

const NO_DEALS = Object.freeze([]);

/**
 * Provides the deal proposals, their load state and the confirmDeal and rejectDeal actions to everything inside it.
 *
 * Nothing loads until a page calls reload, so the Deal Proposals pages show
 * the deals the matcher proposed since they were last open.
 *
 * @param {object} props - Provider props.
 * @param {import("react").ReactNode} props.children - The part of the app that can use the deal proposals.
 * @returns {JSX.Element} The provider.
 */
export default function DealProposalsProvider({ children }) {
  const { user } = useAuth();
  const { countryId } = user;
  const loadDealProposals = useCallback(async () => {
    const [deals, products, countries] = await Promise.all([fetchDeals(countryId), fetchProducts(), fetchCountries()]);
    return toDealProposals(deals, { countryId, products, countries });
  }, [countryId]);
  const { data, status, errorMessage, reload } = useServerData(loadDealProposals);

  /**
   * Approves one deal for the user's country, then loads the deals again.
   *
   * @param {import("./dealProposals.js").DealProposal} deal - The deal to confirm.
   * @returns {Promise<void>}
   * @throws {import("@/api/serverApi.js").ServerApiError} If the server refuses the approval.
   */
  const confirmDeal = useCallback(
    async (deal) => {
      await approveDeal(deal.id, countryId);
      await reload();
    },
    [countryId, reload],
  );

  /**
   * Rejects one deal for the user's country, then loads the deals again; the rejected deal is gone for both sides.
   *
   * @param {import("./dealProposals.js").DealProposal} deal - The deal to reject.
   * @returns {Promise<void>}
   * @throws {import("@/api/serverApi.js").ServerApiError} If the server refuses the rejection.
   */
  const rejectDeal = useCallback(
    async (deal) => {
      await rejectDealOnServer(deal.id, countryId);
      await reload();
    },
    [countryId, reload],
  );

  const state = useMemo(
    () => ({ dealProposals: data ?? NO_DEALS, hasData: data !== null, status, errorMessage, reload, confirmDeal, rejectDeal }),
    [data, status, errorMessage, reload, confirmDeal, rejectDeal],
  );

  return <DealProposalsContext value={state}>{children}</DealProposalsContext>;
}
