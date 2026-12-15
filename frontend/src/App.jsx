/**
 * @file Route table of the application.
 */

import { Navigate, Route, Routes } from "react-router";
import AuthProvider from "@/auth/AuthProvider.jsx";
import RequireAuth from "@/auth/RequireAuth.jsx";
import CookieConsentNotice from "@/features/cookie-consent/components/CookieConsentNotice/CookieConsentNotice.jsx";
import CookieConsentProvider from "@/features/cookie-consent/CookieConsentProvider.jsx";
import DealProposalsProvider from "@/features/deal-proposals/DealProposalsProvider.jsx";
import ExpectedImportsProvider from "@/features/expected-imports/ExpectedImportsProvider.jsx";
import ExportAvailabilityProvider from "@/features/export-availability/ExportAvailabilityProvider.jsx";
import ModeLayout from "@/layouts/ModeLayout/ModeLayout.jsx";
import { DEFAULT_MODE } from "@/layouts/PersonalAreaLayout/modes.js";
import PersonalAreaLayout from "@/layouts/PersonalAreaLayout/PersonalAreaLayout.jsx";
import PublicLayout from "@/layouts/PublicLayout/PublicLayout.jsx";
import DealProposalsPage from "@/pages/DealProposalsPage/DealProposalsPage.jsx";
import ExpectedImportPage from "@/pages/ExpectedImportPage/ExpectedImportPage.jsx";
import ExportAvailabilityPage from "@/pages/ExportAvailabilityPage/ExportAvailabilityPage.jsx";
import HomePage from "@/pages/HomePage/HomePage.jsx";
import NotFoundPage from "@/pages/NotFoundPage/NotFoundPage.jsx";
import SignInPage from "@/pages/SignInPage/SignInPage.jsx";
import { ROUTES } from "@/routes/paths.js";

/**
 * Renders the page that matches the current URL inside its layouts.
 *
 * Public pages use the public layout. The personal area sits under
 * RequireAuth, so only a signed-in user can open it, and it keeps the
 * products the user can export, the expected imports and the deal proposals
 * while it is open. The cookie consent notice sits over every page, since the
 * session depends on the user's answer. Inside it, the Export and Import modes
 * show their options in a sidebar. The router
 * itself is provided by the caller: BrowserRouter in the browser, MemoryRouter
 * in tests.
 *
 * @returns {JSX.Element} The routed application.
 */
export default function App() {
  return (
    <CookieConsentProvider>
      <AuthProvider>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path={ROUTES.home} element={<HomePage />} />
            <Route path={ROUTES.signIn} element={<SignInPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          <Route element={<RequireAuth />}>
            <Route
              path={ROUTES.personalArea}
              element={
                <ExportAvailabilityProvider>
                  <ExpectedImportsProvider>
                    <DealProposalsProvider>
                      <PersonalAreaLayout />
                    </DealProposalsProvider>
                  </ExpectedImportsProvider>
                </ExportAvailabilityProvider>
              }
            >
              <Route index element={<Navigate to={DEFAULT_MODE.path} replace />} />
              <Route path={ROUTES.sell} element={<ModeLayout modeValue="sell" />}>
                <Route path={ROUTES.sellExportAvailability} element={<ExportAvailabilityPage />} />
                <Route path={ROUTES.sellDealProposals} element={<DealProposalsPage side="export" />} />
              </Route>
              <Route path={ROUTES.buy} element={<ModeLayout modeValue="buy" />}>
                <Route path={ROUTES.buyExpectedImport} element={<ExpectedImportPage />} />
                <Route path={ROUTES.buyDealProposals} element={<DealProposalsPage side="import" />} />
              </Route>
            </Route>
          </Route>
        </Routes>
        <CookieConsentNotice />
      </AuthProvider>
    </CookieConsentProvider>
  );
}
