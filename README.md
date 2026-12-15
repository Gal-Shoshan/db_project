# DBWorkshop

A React + Express application for country-level food import requirements, available production, and bilateral trade offers.

## Application functions

- **Expected imports:** historical import average, amount already ordered, amount received in the current year, remaining need, and creation of import requests.
- **Available production:** historical production average, completed exports, open export offers, remaining available amount, and creation of export offers.
- **Trade offers:** offers to import and requests to export, quantity filters, previous-trade-partner filtering, and partial or full fulfillment.
- **Country access:** enter a valid `CountryID` from `DBWorkshop.Countries`. No email, password, registration, or application user table is required.

The backend validates the supplied country ID, signs a short-lived session token, and derives `req.countryID` from that token for every protected query. The frontend cannot change the country for an active session by modifying request parameters or bodies.

## Prerequisites

- Node.js 22+ and npm (for local development)
- MySQL 8.0+ with the `DBWorkshop` schema and source data loaded
- Docker Compose (optional)

## Database migration

Run `backend/migrations.sql` once against the MySQL server after the existing DBWorkshop tables have been created. It makes `TradeOffer.TradeOfferID` auto-incrementing, as required by the API inserts. It does not create an application account table or alter/delete existing trade, import, production, or country data.

## Configuration

Copy `.env.example` to `.env` in the project root and set both values:

```env
DB_PASSWORD=your_mysql_root_password
AUTH_SECRET=a_long_random_secret_value_at_least_32_characters
```

The Docker backend connects to host MySQL through `host.docker.internal`. `compose.yaml` maps the root `.env` values into the backend container. Do not commit `.env` or share it in archives.

For running the backend directly on the host, create `backend/.env` with `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=DBWorkshop`, `PORT=3000`, and `AUTH_SECRET`.

## Run with Docker

From the project root:

```bash
docker compose up --build
```

Open <http://localhost:8080>. The frontend nginx server proxies `/api/` to the backend container.

## Run locally

Terminal 1:

```bash
cd backend
npm install
npm start
```

Terminal 2:

```bash
cd frontend
npm install
npm run dev
```

For Vite development, configure the dev server proxy in `frontend/vite.config.js` or use the Docker/nginx path. The production nginx config already proxies `/api/`.

## API

All `/api/imports`, `/api/production`, and `/api/trades` endpoints require `Authorization: Bearer <token>`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Start a country session (`countryID`) |
| GET | `/api/imports/expected` | Expected imports for the session country |
| GET | `/api/production/expected` | Available production for the session country |
| GET | `/api/trades/offers?direction=import\|export` | Offers to import or requests to export |
| POST | `/api/trades/import-request` | Create import request (`productID`, `amount`) |
| POST | `/api/trades/export-offer` | Create export offer (`productID`, `amount`) |
| POST | `/api/trades/:offerID/fulfill` | Fulfill selected offer (`amount`, `direction`) |

Trade fulfillment runs in a MySQL transaction: the selected offer is locked and reduced, current-year import totals are updated, and trade history is upserted. If any operation fails, the transaction is rolled back.

## Important data assumptions

- Historical import and production averages exclude the current calendar year.
- Completed imports are added to the current-year `Imports` row.
- `TradeHistory.Amount` is cumulative for each importer/exporter/product tuple. The supplied schema has no trade date/year, so completed exports cannot be assigned to individual production years. The production availability calculation therefore subtracts cumulative recorded exports from the historical average; this is a simplifying model assumption, not a year-accurate inventory ledger.
- Existing `TradeHistory` rows are assumed to have the unique key `(ImporterID, ExporterID, ProductID)` and an `Amount` column as shown in `Setup_queries.txt`.

## Security limitation

Country-ID-only access is identification, not strong authentication. Anyone who knows or guesses a valid country ID can start a session for that country. The HMAC token is signed with `AUTH_SECRET`, expires after seven days, and prevents clients from changing the country ID inside an issued token. It does not prove that the person entering the ID is authorized to represent that country. This mode is suitable for a coursework/demo environment, not deployment with real country or trade data. For production use, add a credential or another trusted identity-verification mechanism.
