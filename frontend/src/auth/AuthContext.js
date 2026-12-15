/**
 * @file React context that carries the signed-in user, the session's state and the session actions.
 */

import { createContext } from "react";

/**
 * Context value: the session from useAuth, or null outside AuthProvider.
 *
 * @type {import("react").Context<import("./useAuth.js").AuthSession | null>}
 */
export const AuthContext = createContext(null);
