/**
 * @file Top bar of the public pages: the brand, linking home, and either the sign-in link or the signed-in user's links.
 */

import { Link, NavLink, useNavigate } from "react-router";
import { useAuth } from "@/auth/useAuth.js";
import Brand from "@/components/Brand/Brand.jsx";
import TopBar from "@/components/TopBar/TopBar.jsx";
import { topBarItemClassName } from "@/components/TopBar/topBarItemClassName.js";
import { ROUTES } from "@/routes/paths.js";
import styles from "./NavBar.module.css";

/**
 * Renders the public top bar.
 *
 * A signed-out visitor sees the sign-in link. A signed-in user sees a link
 * back to the personal area and a log-out button instead.
 *
 * @returns {JSX.Element} The navigation bar.
 */
export default function NavBar() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  /**
   * Ends the session and opens the sign-in page.
   */
  const handleLogOut = () => {
    signOut();
    navigate(ROUTES.signIn, { replace: true });
  };

  return (
    <TopBar label="Main">
      <Link to={ROUTES.home} className={styles.brandLink}>
        <Brand />
      </Link>
      <div className={styles.links}>
        {user ? (
          <>
            <NavLink to={ROUTES.personalArea} className={topBarItemClassName}>
              Personal area
            </NavLink>
            <button type="button" className={topBarItemClassName()} onClick={handleLogOut}>
              Log out
            </button>
          </>
        ) : (
          <NavLink to={ROUTES.signIn} className={topBarItemClassName}>
            Sign in
          </NavLink>
        )}
      </div>
    </TopBar>
  );
}
