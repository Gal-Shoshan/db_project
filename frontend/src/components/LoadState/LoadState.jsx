/**
 * @file Stand-in for a page's content while its data loads from the server, or when loading failed.
 */

import Button from "@/components/Button/Button.jsx";
import { LOAD_STATUSES } from "@/hooks/useServerData.js";
import styles from "./LoadState.module.css";

/**
 * Renders a loading line until the first load ends, an error with a Try again button when a load failed, and otherwise the content.
 *
 * @param {object} props - Props.
 * @param {"loading" | "ready" | "failed"} props.status - State of the load, from useServerData.
 * @param {boolean} props.hasData - Whether data from an earlier load is there to show.
 * @param {string | null} props.errorMessage - Why the last load failed.
 * @param {function(): void} props.onRetry - Called when Try again is pressed.
 * @param {import("react").ReactNode} props.children - The content shown once data is there.
 * @returns {JSX.Element} The loading line, the error or the content.
 */
export default function LoadState({ status, hasData, errorMessage, onRetry, children }) {
  if (status === LOAD_STATUSES.FAILED) {
    return (
      <div className={styles.box} role="alert">
        <p className={styles.title}>The data could not be loaded.</p>
        <p className={styles.text}>{errorMessage}</p>
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }
  if (!hasData) {
    return (
      <p className={styles.text} role="status">
        Loading…
      </p>
    );
  }
  return children;
}
