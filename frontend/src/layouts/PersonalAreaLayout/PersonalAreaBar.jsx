/**
 * @file Top bar of the personal area: the brand, the mode selector, the Profile button and the log-out button.
 */

import { useLocation, useNavigate } from "react-router";
import { useAuth } from "@/auth/useAuth.js";
import Brand from "@/components/Brand/Brand.jsx";
import SegmentedControl from "@/components/SegmentedControl/SegmentedControl.jsx";
import TopBar from "@/components/TopBar/TopBar.jsx";
import { topBarItemClassName } from "@/components/TopBar/topBarItemClassName.js";
import ProfileMenu from "@/features/profile/components/ProfileMenu/ProfileMenu.jsx";
import { ROUTES } from "@/routes/paths.js";
import { MODES, findModeByPath, getMode } from "./modes.js";
import styles from "./PersonalAreaBar.module.css";

const MODE_FIELD_NAME = "mode";

/**
 * Renders the full-width personal-area top bar.
 *
 * The brand is not a link, and there is no link to the home page. The
 * Profile button opens a window over the current page instead of leaving it.
 *
 * @returns {JSX.Element} The personal-area top bar.
 */
export default function PersonalAreaBar() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const selectedMode = findModeByPath(pathname);

  /**
   * Opens the chosen mode.
   *
   * @param {string} modeValue - Value of the chosen mode.
   */
  const handleModeChange = (modeValue) => {
    navigate(getMode(modeValue).path);
  };

  /**
   * Ends the session and opens the sign-in page.
   */
  const handleLogOut = () => {
    signOut();
    navigate(ROUTES.signIn, { replace: true });
  };

  return (
    <TopBar label="Personal area" fullWidth>
      <Brand />
      <div className={styles.mode}>
        <SegmentedControl
          label="Mode"
          name={MODE_FIELD_NAME}
          options={MODES}
          value={selectedMode?.value ?? null}
          onChange={handleModeChange}
        />
      </div>
      <div className={styles.actions}>
        <ProfileMenu />
        <button type="button" className={topBarItemClassName()} onClick={handleLogOut}>
          Log out
        </button>
      </div>
    </TopBar>
  );
}
