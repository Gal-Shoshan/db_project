/** @file Starts a session for the selected country using its CountryID. */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/auth/useAuth.js';
import './AccountPage.css';

export default function AccountPage() {
  const [countryID, setCountryID] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await signIn({ countryID });
      navigate('/workspace', { replace: true });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="account-shell"><section className="account-card">
    <div className="brand-mark">DB<span>W</span></div>
    <p className="eyebrow">INTERNATIONAL FOOD TRADE</p>
    <h1>Enter your country ID</h1>
    <p className="muted">The country ID determines which country's import, production and trade data you access.</p>
    <form onSubmit={submit} className="account-form">
      <label>Country ID<input type="number" required min="1" step="1" inputMode="numeric" value={countryID} onChange={e => setCountryID(e.target.value)} placeholder="e.g. 100" /></label>
      {error && <p className="error-text" role="alert">{error}</p>}
      <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : 'Continue'}</button>
    </form>
    <p className="account-switch">No email or password is required.</p>
  </section></main>;
}
