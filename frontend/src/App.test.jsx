/** @file Smoke tests for country-ID access to the DBWorkshop workspace. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '@/test/renderApp.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('DBWorkshop application routes', () => {
  it('redirects the root route to the country-ID sign-in screen', async () => {
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Enter your country ID' })).toBeInTheDocument();
    expect(screen.getByLabelText('Country ID')).toBeInTheDocument();
  });

  it('starts a session using only the country ID', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ token: 'signed-token', user: { CountryID: 100, CountryName: 'Exampleland' } }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderApp('/sign-in');

    await user.type(await screen.findByLabelText('Country ID'), '100');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ countryID: 100 }),
    }));
    expect(await screen.findByText('Exampleland')).toBeInTheDocument();
  });
});
