/**
 * @file Round icon of a country's flag, from the square flags of the flag-icons package bundled with the app.
 */

import { findFlagCode } from "@/features/countries/countryFlagCodes.js";
import styles from "./CountryFlag.module.css";

const FLAG_FILE_PATTERN = /\/([a-z0-9-]+)\.svg$/;

/**
 * URL of each bundled square flag, by ISO code.
 *
 * Each flag is its own file, never inlined, so a page downloads only the
 * flag it shows.
 *
 * @type {Readonly<Record<string, string>>}
 */
const FLAG_URL_BY_CODE = Object.freeze(
  Object.fromEntries(
    Object.entries(
      import.meta.glob("/node_modules/flag-icons/flags/1x1/*.svg", { eager: true, query: "?no-inline", import: "default" }),
    ).map(([path, url]) => [path.match(FLAG_FILE_PATTERN)[1], url]),
  ),
);

/**
 * Renders the country's flag in a circle, or a neutral circle when the country has no known flag.
 *
 * The icon is decorative: the country's name is always shown next to it.
 *
 * @param {object} props - Flag props.
 * @param {string} props.countryId - The CountryID.
 * @returns {JSX.Element} The flag icon.
 */
export default function CountryFlag({ countryId }) {
  const flagCode = findFlagCode(countryId);
  const flagUrl = flagCode === null ? undefined : FLAG_URL_BY_CODE[flagCode];
  if (flagUrl === undefined) {
    return <span className={`${styles.flag} ${styles.placeholder}`} data-flag="none" aria-hidden="true" />;
  }
  return <img src={flagUrl} alt="" className={styles.flag} data-flag={flagCode} width="40" height="40" />;
}
