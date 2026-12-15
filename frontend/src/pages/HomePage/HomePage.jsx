/**
 * @file Home page: introduces the application; the sign-in link is in the top bar.
 */

import { APP_NAME } from "@/constants/app.js";
import { useDocumentTitle } from "@/hooks/useDocumentTitle.js";
import styles from "./HomePage.module.css";

/**
 * Renders the welcome message.
 *
 * @returns {JSX.Element} The home page.
 */
export default function HomePage() {
  useDocumentTitle();

  return (
    <section className={styles.hero}>
      <h1 className={styles.title}>Welcome to {APP_NAME}</h1>
      <p className={styles.lead}>Sign in with your country to get started.</p>
    </section>
  );
}
