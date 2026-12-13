/**
 * @file Table cell content that shows an amount with a small bar, the percent of it reached so far and the units still missing.
 */

import { formatCount } from "@/utils/formatters.js";
import { getAmountProgress, getMissingAmount } from "@/utils/amountProgress.js";
import styles from "./AmountProgress.module.css";

/**
 * Returns the missing units as shown, for example "66 left", or "30 extra" when the amount was passed.
 *
 * @param {number} missingAmount - The amount minus the units reached.
 * @returns {string} The label.
 */
const describeMissing = (missingAmount) =>
  missingAmount < 0 ? `${formatCount(-missingAmount)} extra` : `${formatCount(missingAmount)} left`;

/**
 * Renders the amount, and under it a thin bar, the percent of the amount reached so far and the units still missing.
 *
 * The bar stays full and the percent reads "100+" when the amount was
 * passed; the missing units then read as extra. The bar is hidden from screen
 * readers, which read the percent with the reached word, and the missing units.
 *
 * @param {object} props - Progress props.
 * @param {number} props.amount - The amount shown, which the progress is measured against.
 * @param {number} props.reachedAmount - Units reached so far, such as units received or ordered.
 * @param {string} props.reachedWord - What reaching means, read after the percent, for example "received".
 * @returns {JSX.Element} The amount and its progress.
 */
export default function AmountProgress({ amount, reachedAmount, reachedWord }) {
  const progress = getAmountProgress(reachedAmount, amount);
  const isComplete = progress.percent === 100;

  return (
    <div className={styles.progress}>
      <span className={styles.amount}>{formatCount(amount)}</span>
      <span className={styles.meter}>
        <span className={styles.track} aria-hidden="true">
          <span
            className={`${styles.fill} ${isComplete ? styles.complete : ""}`}
            style={{ width: `${progress.percent}%` }}
          />
        </span>
        <span className={styles.percent}>
          <span className="visually-hidden">, </span>
          {progress.label}
          <span className="visually-hidden"> {reachedWord}, </span>
        </span>
        <span className={styles.missing}>{describeMissing(getMissingAmount(reachedAmount, amount))}</span>
      </span>
    </div>
  );
}
