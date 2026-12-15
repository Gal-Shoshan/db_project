/**
 * @file Hook that holds data loaded from the server, with its loading state and a way to load it again.
 */

import { useCallback, useState } from "react";

/**
 * Where a load stands.
 *
 * @type {Readonly<{LOADING: "loading", READY: "ready", FAILED: "failed"}>}
 */
export const LOAD_STATUSES = Object.freeze({ LOADING: "loading", READY: "ready", FAILED: "failed" });

/**
 * Data from the server and its state.
 *
 * @typedef {object} ServerData
 * @property {T | null} data - The last data loaded, or null before the first load ends.
 * @property {"loading" | "ready" | "failed"} status - Loading until the first load ends, then whether the last load worked.
 * @property {string | null} errorMessage - Why the last load failed, or null.
 * @property {function(): Promise<void>} reload - Loads the data again; it never throws.
 * @template T
 */

/**
 * Holds data that a function loads from the server.
 *
 * Nothing loads until reload is called, so a page loads fresh data each time
 * it opens by calling reload in an effect. Earlier data stays shown while a
 * new load runs.
 *
 * @param {function(): Promise<T>} load - Loads the data; keep it stable with useCallback.
 * @returns {ServerData<T>} The data, its state and reload.
 * @template T
 */
export function useServerData(load) {
  const [state, setState] = useState({ data: null, status: LOAD_STATUSES.LOADING, errorMessage: null });

  const reload = useCallback(async () => {
    try {
      const data = await load();
      setState({ data, status: LOAD_STATUSES.READY, errorMessage: null });
    } catch (error) {
      setState((current) => ({ ...current, status: LOAD_STATUSES.FAILED, errorMessage: error.message }));
    }
  }, [load]);

  return { ...state, reload };
}
