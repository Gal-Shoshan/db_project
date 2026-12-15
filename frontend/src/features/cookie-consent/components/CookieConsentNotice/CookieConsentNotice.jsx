/**
 * @file Cookie consent notice: a small window in the corner of the page that asks whether the session may use a cookie.
 */

import { useId, useRef, useState } from "react";
import { useAuth } from "@/auth/useAuth.js";
import { SESSION_KINDS } from "@/auth/sessionKinds.js";
import Button from "@/components/Button/Button.jsx";
import { COOKIE_CONSENT } from "../../cookieConsent.js";
import { useCookieConsent } from "../../useCookieConsent.js";
import CookieIcon from "./CookieIcon.jsx";
import styles from "./CookieConsentNotice.module.css";

/**
 * Moves keyboard focus to the page's main content, so it is not lost when the notice closes.
 */
function focusMainContent() {
  const main = document.querySelector("main");
  if (main === null) {
    return;
  }
  if (!main.hasAttribute("tabindex")) {
    main.setAttribute("tabindex", "-1");
  }
  main.focus({ preventScroll: true });
}

/**
 * Renders the notice while the user has not answered and the session has no cookie.
 *
 * It is a labelled region, not a modal window: the page stays usable around
 * it, and it never takes focus by itself. Accept lets sign-in use a cookie
 * and, for a user already signed in, moves the current session into one.
 * Decline keeps the session in the page's memory until the tab is closed.
 *
 * @returns {JSX.Element | null} The notice, or nothing.
 */
export default function CookieConsentNotice() {
  const { consent, answerConsent } = useCookieConsent();
  const { isRestoring, sessionKind, moveSessionToCookie } = useAuth();
  const [errorMessage, setErrorMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const noticeRef = useRef(null);
  const titleId = useId();
  const textId = useId();

  if (consent !== null || isRestoring || sessionKind === SESSION_KINDS.COOKIE) {
    return null;
  }

  /**
   * Stores the answer, closes the notice and keeps keyboard focus on the page.
   *
   * @param {"accepted" | "declined"} answer - The user's answer.
   */
  const finish = (answer) => {
    const hadFocus = noticeRef.current?.contains(document.activeElement) ?? false;
    answerConsent(answer);
    if (hadFocus) {
      focusMainContent();
    }
  };

  /**
   * Accepts the cookie, first moving a signed-in user's session into it.
   *
   * @returns {Promise<void>}
   */
  const handleAccept = async () => {
    if (sessionKind === SESSION_KINDS.MEMORY) {
      setIsSaving(true);
      try {
        await moveSessionToCookie();
      } catch (error) {
        setErrorMessage(error.message);
        setIsSaving(false);
        return;
      }
    }
    finish(COOKIE_CONSENT.ACCEPTED);
  };

  return (
    <section ref={noticeRef} className={styles.notice} aria-labelledby={titleId} aria-describedby={textId}>
      <CookieIcon />
      <div className={styles.body}>
        <h2 id={titleId} className={styles.title}>
          Cookies
        </h2>
        <p id={textId} className={styles.text}>
          We use one cookie only to keep you signed in when you reload the page.
        </p>
        {errorMessage && (
          <p className={styles.error} role="alert">
            {errorMessage}
          </p>
        )}
        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => finish(COOKIE_CONSENT.DECLINED)} disabled={isSaving}>
            Decline
          </Button>
          <Button onClick={handleAccept} disabled={isSaving}>
            Accept
          </Button>
        </div>
      </div>
    </section>
  );
}
