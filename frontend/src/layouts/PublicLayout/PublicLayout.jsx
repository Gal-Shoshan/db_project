/**
 * @file Page frame of the public pages: the public top bar above the current page.
 */

import { Outlet } from "react-router";
import NavBar from "@/components/NavBar/NavBar.jsx";
import styles from "./PublicLayout.module.css";

/**
 * Renders the public top bar and, below it, the public page that matches the current route.
 *
 * Opening a public page keeps the session: only logging out and an expired
 * session end it.
 *
 * @returns {JSX.Element} The page frame.
 */
export default function PublicLayout() {
  return (
    <div className={styles.layout}>
      <NavBar />
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
