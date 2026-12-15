
/** @file Main DBWorkshop workspace: import needs, export capacity and matching trade offers. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth.js';
import './WorkspacePage.css';

const API = '/api';
const QUANTITY_PRECISION = 2;
const QUANTITY_STEP = 0.01;
const EPSILON = 1e-8;

function inputQuantity(value) {
  return (Math.floor(Number(value) * 100 + 1e-8) / 100).toFixed(2);
}

const number = value =>
  Number(value ?? 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: QUANTITY_PRECISION,
  });

// Accept positive decimal quantities with up to two decimal places.
function parseQuantity(value) {
  const raw = String(value ?? '').trim();

  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    return null;
  }

  const amount = Number(raw);

  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  return amount;
}

function isWithinLimit(amount, maximum) {
  return Number.isFinite(maximum) &&
    maximum > 0 &&
    amount <= maximum + EPSILON;
}

export default function WorkspacePage() {
  const { user, token, signOut } = useAuth();

  const [section, setSection] = useState('imports');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sort, setSort] = useState('default');
  const [increased, setIncreased] = useState(false);
  const [direction, setDirection] = useState('import');
  const [filter, setFilter] = useState('all');
  const [previousDeals, setPreviousDeals] = useState(false);
  const [quantity, setQuantity] = useState({});
  const [busyID, setBusyID] = useState(null);
  const [notice, setNotice] = useState('');

  // --------------------------------------------------
  // API REQUEST
  // --------------------------------------------------

  const request = useCallback(async (path, options = {}) => {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...options.headers,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Request failed.');
    }

    return data;
  }, [token]);

  // --------------------------------------------------
  // LOAD PAGE DATA
  // --------------------------------------------------

  const load = useCallback(async ({ clearNotice = true } = {}) => {
    setLoading(true);
    setError('');

    if (clearNotice) {
      setNotice('');
    }

    try {
      let data;

      if (section === 'imports') {
        const params = new URLSearchParams({
          sort: sort === 'default' ? 'needed_desc' : sort,
          increased: String(increased),
        });

        data = await request(`/imports/expected?${params}`);

      } else if (section === 'production') {
        const params = new URLSearchParams({
          sort: sort === 'default' ? 'available_desc' : sort,
          increased: String(increased),
        });

        data = await request(`/production/expected?${params}`);

      } else {
        const params = new URLSearchParams({
          direction,
          sort: sort === 'default' ? 'amount_desc' : sort,
          filter,
          previousDeals: String(previousDeals),
        });

        data = await request(`/trades/offers?${params}`);
      }

      setRows(data);

    } catch (e) {
      setError(e.message);
      setRows([]);

    } finally {
      setLoading(false);
    }
  }, [
    section,
    sort,
    increased,
    direction,
    filter,
    previousDeals,
    request,
  ]);

  useEffect(() => {
    load();
  }, [load]);

  // --------------------------------------------------
  // STATISTICS
  // --------------------------------------------------

  const stats = useMemo(() => ({
    count: rows.length,
    total: rows.reduce(
      (sum, row) =>
        sum + Number(
          row.NeededAmount ??
          row.AvailableAmount ??
          row.MaxFulfillable ??
          0
        ),
      0
    ),
  }), [rows]);

  // --------------------------------------------------
  // CREATE IMPORT REQUEST / EXPORT OFFER
  // --------------------------------------------------

  async function createOffer(row, kind) {
    const isImport = kind === 'import';

    const maximum = Number(
      isImport ? row.NeededAmount : row.AvailableAmount
    );

    const defaultAmount = Math.max(0, maximum);

    const amount = parseQuantity(
  quantity[row.ProductID] ?? inputQuantity(defaultAmount)
);

    if (amount === null) {
      setError(
        `Enter a positive quantity with up to ${QUANTITY_PRECISION} decimal places.`
      );
      return;
    }

    if (!isWithinLimit(amount, maximum)) {
      setError(
        `Quantity cannot exceed ${number(maximum)} tonnes.`
      );
      return;
    }

    setBusyID(row.ProductID);
    setError('');
    setNotice('');

    try {
      await request(
        `/trades/${isImport ? 'import-request' : 'export-offer'}`,
        {
          method: 'POST',
          body: JSON.stringify({
            productID: row.ProductID,
            amount,
          }),
        }
      );

      setNotice(
        `${isImport ? 'Import request' : 'Export offer'} created for ${row.ProductName}.`
      );

      await load({ clearNotice: false });

    } catch (e) {
      setError(e.message);

    } finally {
      setBusyID(null);
    }
  }

  // --------------------------------------------------
  // FULFILL TRADE OFFER
  // --------------------------------------------------

  async function fulfill(row) {
    const maximum = Number(row.MaxFulfillable);

    const amount = parseQuantity(
      quantity[row.TradeOfferID] ?? inputQuantity(maximum)
    );

    if (amount === null) {
      setError(
        `Enter a positive quantity with up to ${QUANTITY_PRECISION} decimal places.`
      );
      return;
    }

    if (!isWithinLimit(amount, maximum)) {
      setError(
        `Choose an amount from 0.01 to ${number(maximum)}.`
      );
      return;
    }

    setBusyID(row.TradeOfferID);
    setError('');
    setNotice('');

    try {
      await request(
        `/trades/${row.TradeOfferID}/fulfill`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount,
            direction,
          }),
        }
      );

      setNotice(
        `Trade completed: ${number(amount)} tonnes of ${row.ProductName}.`
      );

      await load({ clearNotice: false });

    } catch (e) {
      setError(e.message);

    } finally {
      setBusyID(null);
    }
  }

  // --------------------------------------------------
  // PAGE TITLE
  // --------------------------------------------------

  const title =
    section === 'imports'
      ? 'Expected imports'
      : section === 'production'
        ? 'Available production'
        : 'Trade offers';

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="workspace">

      <header className="workspace-header">
        <div>
          <div className="workspace-brand">
            DB<span>W</span>
          </div>

          <div className="workspace-subtitle">
            Food trade coordination
          </div>
        </div>

        <div className="user-menu">
          <span>
            {user?.CountryName || `Country ${user?.CountryID}`}
          </span>

          <button onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      <main className="workspace-main">

        <div className="welcome-line">
          <div>
            <p className="eyebrow">COUNTRY WORKSPACE</p>

            <h1>{title}</h1>

            <p className="muted">
              Manage import requirements, exportable production
              and bilateral trade.
            </p>
          </div>

          <div className="country-chip">
            Country ID <b>{user?.CountryID}</b>
          </div>
        </div>

        {/* SECTION NAVIGATION */}

        <nav className="section-tabs" aria-label="Workspace sections">

          <button
            className={section === 'imports' ? 'active' : ''}
            onClick={() => {
              setSection('imports');
              setSort('default');
            }}
          >
            Expected imports
          </button>

          <button
            className={section === 'production' ? 'active' : ''}
            onClick={() => {
              setSection('production');
              setSort('default');
            }}
          >
            Available production
          </button>

          <button
            className={section === 'trades' ? 'active' : ''}
            onClick={() => {
              setSection('trades');
              setSort('default');
            }}
          >
            Trade offers
          </button>

        </nav>

        <section className="data-panel">

          {/* PANEL HEADER */}

          <div className="panel-top">
            <div>
              <h2>{title}</h2>

              <p className="muted">
                {stats.count}{' '}
                {section === 'trades'
                  ? 'matching offers'
                  : 'products'}
                {' · '}
                {number(stats.total)} tonnes across listed rows
              </p>
            </div>

            <button
              className="refresh-button"
              onClick={load}
              disabled={loading}
            >
              ↻ Refresh
            </button>
          </div>

          {/* FILTERS */}

          <div className="filters">

            {section === 'trades' ? (

              <>
                <div className="segmented">

                  <button
                    className={direction === 'import' ? 'selected' : ''}
                    onClick={() => {
                      setDirection('import');
                      setFilter('all');
                    }}
                  >
                    Offers to import
                  </button>

                  <button
                    className={direction === 'export' ? 'selected' : ''}
                    onClick={() => {
                      setDirection('export');
                      setFilter('all');
                    }}
                  >
                    Requests to export
                  </button>

                </div>

                <label>
                  Quantity filter

                  <select
                    value={filter}
                    onChange={e => setFilter(e.target.value)}
                  >
                    <option value="all">All offers</option>
                    <option value="complete">
                      Can fulfill entire offer
                    </option>
                    <option value="cover">
                      Can cover full capacity / need
                    </option>
                  </select>
                </label>

                <label className="check-filter">
                  <input
                    type="checkbox"
                    checked={previousDeals}
                    onChange={e => setPreviousDeals(e.target.checked)}
                  />

                  Previous trade partners
                </label>

                <label>
                  Sort by

                  <select
                    value={sort}
                    onChange={e => setSort(e.target.value)}
                  >
                    <option value="default">Largest quantity</option>
                    <option value="amount_asc">Smallest quantity</option>
                    <option value="country">Country name</option>
                    <option value="product">Product name</option>
                  </select>
                </label>

              </>

            ) : (

              <>
                <label>
                  Sort by

                  <select
                    value={sort}
                    onChange={e => setSort(e.target.value)}
                  >
                    {section === 'imports' ? (
                      <>
                        <option value="default">Most needed</option>
                        <option value="needed_asc">Least needed</option>
                        <option value="average_desc">Highest average</option>
                        <option value="name">Product name</option>
                      </>
                    ) : (
                      <>
                        <option value="default">Most available</option>
                        <option value="available_asc">Least available</option>
                        <option value="average_desc">
                          Highest average production
                        </option>
                        <option value="name">Product name</option>
                      </>
                    )}
                  </select>
                </label>

                <label className="check-filter">
                  <input
                    type="checkbox"
                    checked={increased}
                    onChange={e => setIncreased(e.target.checked)}
                  />

                  Last year above historical average
                </label>
              </>

            )}

          </div>

          {/* FEEDBACK */}

          {error && (
            <div className="alert error" role="alert">
              {error}
            </div>
          )}

          {notice && (
            <div className="alert success" role="status">
              {notice}
            </div>
          )}

          {/* DATA TABLE */}

          {loading ? (

            <div className="empty-state">
              Loading data…
            </div>

          ) : rows.length === 0 ? (

            <div className="empty-state">
              No matching records found. Check that historical
              data and trade offers are available for this country.
            </div>

          ) : (

            <div className="table-wrap">

              <table>

                <thead>
                  <tr>

                    {section === 'imports' ? (
                      <>
                        <th>Product</th>
                        <th>Historical avg.</th>
                        <th>Ordered</th>
                        <th>Received</th>
                        <th>Still needed</th>
                        <th>Request tonnes</th>
                        <th></th>
                      </>
                    ) : section === 'production' ? (
                      <>
                        <th>Product</th>
                        <th>Historical avg.</th>
                        <th>Last recorded</th>
                        <th>Already exported</th>
                        <th>Available</th>
                        <th>Offer tonnes</th>
                        <th></th>
                      </>
                    ) : (
                      <>
                        <th>Partner country</th>
                        <th>Product</th>
                        <th>Offer / request</th>
                        <th>Your capacity</th>
                        <th>Max fulfillable</th>
                        <th>Fulfill tonnes</th>
                        <th></th>
                      </>
                    )}

                  </tr>
                </thead>

                <tbody>

                  {rows.map(row => {

                    if (section === 'imports') {
                      const maximum = Math.max(
                        0,
                        Number(row.NeededAmount ?? 0)
                      );

                      const receivedAmount =
                        row.ReceivedAmount ?? row.CompletedAmount ?? 0;

                      return (
                        <tr key={row.ProductID}>

                          <td className="product-name">
                            {row.ProductName}
                          </td>

                          <td>{number(row.AverageImport)}</td>

                          <td>{number(row.OrderedAmount)}</td>

                          <td>{number(receivedAmount)}</td>

                          <td className={
                            Number(row.NeededAmount) < 0
                              ? 'negative'
                              : 'positive'
                          }>
                            {number(row.NeededAmount)}
                          </td>

                          <td>
                            <input
                              className="quantity-input"
                              type="number"
                              min={QUANTITY_STEP}
                              max={maximum}
                              step={QUANTITY_STEP}
                              value={
                                quantity[row.ProductID] ??
                                inputQuantity(maximum)
                              }
                              onChange={e =>
                                setQuantity({
                                  ...quantity,
                                  [row.ProductID]: e.target.value,
                                })
                              }
                            />
                          </td>

                          <td>
                            <button
                              className="row-action"
                              disabled={
                                busyID === row.ProductID ||
                                maximum <= 0
                              }
                              onClick={() => createOffer(row, 'import')}
                            >
                              {busyID === row.ProductID
                                ? '…'
                                : 'Request'}
                            </button>
                          </td>

                        </tr>
                      );
                    }

                    if (section === 'production') {
                      const maximum = Math.max(
                        0,
                        Number(row.AvailableAmount ?? 0)
                      );

                      return (
                        <tr key={row.ProductID}>

                          <td className="product-name">
                            {row.ProductName}
                          </td>

                          <td>{number(row.AverageProduction)}</td>

                          <td>{number(row.LatestProduction)}</td>

                          <td>{number(row.ExportedAmount)}</td>

                          <td className="positive">
                            {number(row.AvailableAmount)}
                          </td>

                          <td>
                            <input
                              className="quantity-input"
                              type="number"
                              min={QUANTITY_STEP}
                              max={maximum}
                              step={QUANTITY_STEP}
                              value={
                                quantity[row.ProductID] ??
                                inputQuantity(maximum)
                              }
                              onChange={e =>
                                setQuantity({
                                  ...quantity,
                                  [row.ProductID]: e.target.value,
                                })
                              }
                            />
                          </td>

                          <td>
                            <button
                              className="row-action"
                              disabled={
                                busyID === row.ProductID ||
                                maximum <= 0
                              }
                              onClick={() => createOffer(row, 'export')}
                            >
                              {busyID === row.ProductID
                                ? '…'
                                : 'Offer'}
                            </button>
                          </td>

                        </tr>
                      );
                    }

                    const maximum = Math.max(
                      0,
                      Number(row.MaxFulfillable ?? 0)
                    );

                    return (
                      <tr key={row.TradeOfferID}>

                        <td className="product-name">
                          {row.PartnerCountry}
                        </td>

                        <td>{row.ProductName}</td>

                        <td>{number(row.Amount)}</td>

                        <td>{number(row.Capacity)}</td>

                        <td className="positive">
                          {number(row.MaxFulfillable)}
                        </td>

                        <td>
                          <input
                            className="quantity-input"
                            type="number"
                            min={QUANTITY_STEP}
                            max={maximum}
                            step={QUANTITY_STEP}
                            value={
                              quantity[row.TradeOfferID] ??
                              inputQuantity(maximum)
                            }
                            onChange={e =>
                              setQuantity({
                                ...quantity,
                                [row.TradeOfferID]: e.target.value,
                              })
                            }
                          />
                        </td>

                        <td>
                          <button
                            className="row-action"
                            disabled={
                              busyID === row.TradeOfferID ||
                              maximum <= 0
                            }
                            onClick={() => fulfill(row)}
                          >
                            {busyID === row.TradeOfferID
                              ? '…'
                              : 'Fulfill'}
                          </button>
                        </td>

                      </tr>
                    );
                  })}

                </tbody>

              </table>

            </div>
          )}

          <p className="table-footnote">
            Quantities are in tonnes. Values support up to two decimal
            places. Historical averages exclude the current calendar
            year. Trade completion updates import totals and trade
            history together.
          </p>

        </section>

      </main>

    </div>
  );
}
