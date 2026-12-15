/**
 * @file Route guard that only lets signed-in users reach the pages nested under it.
 */

import { Navigate, Outlet } from "react-router";
import { ROUTES } from "@/routes/paths.js";
import { useAuth } from "./useAuth.js";

const SESSION_EXPIRED_NOTICE = Object.freeze({ notice: "Your session has expired. Please sign in again." });

/**
 * Renders the nested page for a signed-in user and sends anyone else to the sign-in page.
 *
 * While the session of the cookie is being restored after a reload, it shows
 * a loading line instead of deciding. After the session expired, the sign-in
 * page gets the message to show.
 *
 * @returns {JSX.Element} The nested page, a loading line, or a redirect to the sign-in page.
 */
export default function RequireAuth() {
  const { user, hasExpired, isRestoring } = useAuth();
  if (isRestoring) {
    return <p role="status">Loading…</p>;
  }
  if (user) {
    return <Outlet />;
  }
  return <Navigate to={ROUTES.signIn} replace state={hasExpired ? SESSION_EXPIRED_NOTICE : undefined} />;
}
