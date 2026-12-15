/**
 * @file Profile button of the personal-area top bar and the window it opens under itself.
 */

import { useEffect, useId, useRef, useState } from "react";
import { useAuth } from "@/auth/useAuth.js";
import { topBarItemClassName } from "@/components/TopBar/topBarItemClassName.js";
import CountryFlag from "@/features/countries/components/CountryFlag/CountryFlag.jsx";
import SetPasswordForm from "@/features/profile/components/SetPasswordForm/SetPasswordForm.jsx";
import styles from "./ProfileMenu.module.css";

/**
 * Renders the Profile button and, while it is open, the window with the signed-in country's flag, name and set password form.
 *
 * The button opens and closes the window. A click outside it or Escape also
 * closes it; Escape returns the focus to the button. The window takes the
 * focus when it opens, so Tab moves on through its fields.
 *
 * @returns {JSX.Element} The Profile button and its window.
 */
export default function ProfileMenu() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);
  const buttonRef = useRef(null);
  const windowRef = useRef(null);
  const windowId = useId();
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    windowRef.current.focus();

    /**
     * Closes the window when the pointer goes down outside the button and the window.
     *
     * @param {PointerEvent} event - The pointer event.
     */
    const closeOnOutsidePointer = (event) => {
      if (!menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    /**
     * Closes the window on Escape and puts the focus back on the button.
     *
     * @param {KeyboardEvent} event - The key event.
     */
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        buttonRef.current.focus();
      }
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  return (
    <div ref={menuRef} className={styles.menu}>
      <button
        ref={buttonRef}
        type="button"
        className={topBarItemClassName({ isActive: isOpen })}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? windowId : undefined}
        onClick={() => setIsOpen((wasOpen) => !wasOpen)}
      >
        Profile
      </button>
      {isOpen && (
        <div id={windowId} ref={windowRef} role="dialog" aria-labelledby={titleId} tabIndex={-1} className={styles.window}>
          <div className={styles.country}>
            <CountryFlag countryId={user.countryId} />
            <h2 id={titleId} className={styles.name}>
              {user.countryName}
            </h2>
          </div>
          <SetPasswordForm countryId={user.countryId} />
        </div>
      )}
    </div>
  );
}
