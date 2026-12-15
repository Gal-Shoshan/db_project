/**
 * @file Inline SVG of a chocolate-chip cookie with a bite taken out, shown in the cookie consent notice.
 */

import styles from "./CookieConsentNotice.module.css";

/**
 * Renders the cookie picture; it is decorative, so screen readers skip it.
 *
 * @returns {JSX.Element} The SVG.
 */
export default function CookieIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        className={styles.dough}
        d="M24 4a20 20 0 1 0 20 20a6 6 0 0 1-7-6a6 6 0 0 1-6-7a7 7 0 0 1-7-7z"
      />
      <circle className={styles.chip} cx="16" cy="17" r="2.6" />
      <circle className={styles.chip} cx="28" cy="22" r="2.2" />
      <circle className={styles.chip} cx="15" cy="30" r="2.4" />
      <circle className={styles.chip} cx="26" cy="34" r="2.8" />
      <circle className={styles.chip} cx="35" cy="30" r="2" />
      <circle className={styles.crumb} cx="40" cy="12" r="1.4" />
      <circle className={styles.crumb} cx="44" cy="17" r="1" />
    </svg>
  );
}
