/** @file Provides the active country-ID session. */
import { useCallback, useMemo, useState } from 'react';
import { AuthContext } from './AuthContext.js';

const API = '/api';
const storedToken = () => localStorage.getItem('dbw_token');
const storedUser = () => {
  try { return JSON.parse(localStorage.getItem('dbw_country') || 'null'); } catch { return null; }
};

export default function AuthProvider({ children }) {
  const [token, setToken] = useState(storedToken);
  const [user, setUser] = useState(storedUser);

  const signIn = useCallback(async ({ countryID }) => {
    const response = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ countryID: Number(countryID) }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not start country session.');

    localStorage.setItem('dbw_token', data.token);
    localStorage.setItem('dbw_country', JSON.stringify(data.user));
    // Remove keys from the previous email/password authentication flow.
    localStorage.removeItem('dbw_user');
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const signOut = useCallback(() => {
    localStorage.removeItem('dbw_token');
    localStorage.removeItem('dbw_country');
    localStorage.removeItem('dbw_user');
    setToken(null);
    setUser(null);
  }, []);

  const session = useMemo(() => ({ user, token, signIn, signOut }), [user, token, signIn, signOut]);
  return <AuthContext value={session}>{children}</AuthContext>;
}
