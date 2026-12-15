# server_api

Serves the web app's trade data from the MySQL database and matches import orders with export offers into deals that both sides approve.

## Overview

The web app calls it over HTTP. It reads countries, products, imports and production from the `DBWorkshop` database, checks each country's password hash, and stores orders, offers and deals there, so a restart keeps them. Each request acts for the country of its session token.

How matching works:

- An order or offer is a row of `TradeOffer`. A deal is a row of `TradeProposal`, and a deal both sides approved is added to `TradeHistory`.
- An order can get deals with several exporters, and an offer with several importers. A deal can cover part of each.
- A proposed deal holds its amount like an approved one, so nobody gets more than they ordered or offered.
- Rejecting or expiring a deal frees its amount, and both sides are matched again, but not with each other. A rejected deal is deleted, and its order and offer are kept in `RejectedTradePair`.
- The longest-waiting order and offer are served first. A side that lets a deal expire without answering moves to the end of the queue.
- A country is never matched with itself. `GET /deals` lists only deals proposed this calendar year (UTC); older ones stay stored.

## Tech stack

| Component | Technology | Version |
| --- | --- | --- |
| Language | JavaScript | ES modules |
| Runtime | Node.js | 24 (`node:24-alpine` in Docker) |
| Framework | Express | 5.3.0 |
| Database | MySQL (`mysql:8.4` in Docker) | 8.4 |
| Database driver | mysql2 | 3.27.0 |
| Tests | Node.js test runner | Built into Node.js |
| Linting | ESLint | 10.17.0 |

## How to run

### Local

Start the database from the project folder first; see Docker below.

```bash
docker compose up -d db
```

In `server_api/`, install the dependencies. Run it once, and again when `package.json` changes.

```bash
npm install
```

Copy the example settings, then set `DB_PASSWORD` and `SESSION_SECRET` to the values in the project's `.env`. Run it once.

```bash
cp .env.example .env
```

Start the server with reload on every save. It prints `Server listening on port 3000.`; Ctrl+C stops it.

```bash
npm run dev
```

Start the server without reload, as the Docker image does. Ctrl+C stops it.

```bash
npm start
```

### Docker

From the project folder, build and start the database, this server and the web app; the server is at `http://localhost:3000`. The first start loads the CSV files into the database. Ctrl+C stops it.

```bash
docker compose up --build
```

Build and start only the database and this server, in the background.

```bash
docker compose up --build -d server_api
```

Stop and remove only this server's container.

```bash
docker compose rm -sf server_api
```

## Base URL and port

| Environment | Base URL | Port |
| --- | --- | --- |
| Local | `http://localhost:3000` | `3000` |
| Docker Compose | `http://localhost:3000` | `3000` |
| Through the web app (Vite or nginx) | `http://localhost:5173/api` or `http://localhost:8080/api` | `5173` or `8080` |

The `PORT` environment variable sets the port. Its default is `3000`.

## Authentication

`POST /sign-in` checks a country's password against its scrypt hash in the `CountryPassword` table and starts a session.

- The session token is signed with `SESSION_SECRET` and holds only the country id and its expiry time. The server stores no sessions.
- A token is valid for 5 minutes. Every request with a valid token gets a new one, valid for another 5 minutes. An expired token is never renewed.
- With `"useCookie": true` the token is sent in the `session` cookie: `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age=300`, and `Secure` over HTTPS. Without it, the token comes back in the `X-Session-Token` response header; send it as `Authorization: Bearer <token>`, and replace it with each response's `X-Session-Token`.
- Every endpoint except `/health`, `GET /countries`, `POST /sign-in` and `POST /sign-out` needs a valid token, or answers `401` with `session_expired`.
- The acting country comes from the token. A `:countryId`, `userId` or order, offer or deal of another country gets `403`.

The examples below act for the country they name. Sign in as that country first with `-c cookies.txt` and `"useCookie": true`; each example then sends the cookie with `-b cookies.txt`.

## Protocol

| Protocol | Transport | Format |
| --- | --- | --- |
| REST | HTTP/1.1 | JSON |

## Endpoints

Country (`userId`) and product ids are the ids of the `Countries` and `Products` tables. Requests take them as whole numbers or strings of digits, and responses return them as strings.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Says whether the server is up |
| `POST` | `/sign-in` | Checks a country's password, starts a session and returns the country |
| `GET` | `/session` | Returns the country of the session |
| `POST` | `/session/cookie` | Moves a header session into the session cookie |
| `POST` | `/sign-out` | Clears the session cookie |
| `PUT` | `/countries/:countryId/password` | Checks the current password, then stores the new one hashed with a new salt |
| `GET` | `/countries` | Lists the countries, by name |
| `GET` | `/countries/:countryId/expected-imports` | The country's imported products: average of the 5 latest years, amount ordered, amount received, yearly history |
| `GET` | `/countries/:countryId/export-availability` | The country's produced products: latest year, average of the 5 latest years, amount offered, amount shipped, yearly history |
| `GET` | `/products` | Lists the products, by name |
| `POST` | `/orders` | Places an import order and proposes the deals it makes possible |
| `GET` | `/orders` | Lists the country's orders, oldest first; filters: `productId`, `status` |
| `GET` | `/orders/:id` | Returns one order |
| `DELETE` | `/orders/:id` | Cancels an open order: rejects its proposed deals, keeps its approved deals |
| `PUT` | `/orders/total` | Sets a country's total ordered of a product, raising or lowering it, never below the amount received |
| `POST` | `/offers` | Places an export offer and proposes the deals it makes possible |
| `GET` | `/offers` | Lists the country's offers, oldest first; filters: `productId`, `status` |
| `GET` | `/offers/:id` | Returns one offer |
| `DELETE` | `/offers/:id` | Cancels an open offer: rejects its proposed deals, keeps its approved deals |
| `PUT` | `/offers/total` | Sets a country's total offered of a product, raising or lowering it, never below the amount sent |
| `GET` | `/deals` | Lists this year's deals of the country on either side, oldest first; filters: `productId`, `status` |
| `GET` | `/deals/:id` | Returns one deal |
| `POST` | `/deals/:id/approve` | Approves a proposed deal for one side; approved, and added to the trade history, once both sides have |
| `POST` | `/deals/:id/reject` | Rejects and deletes a deal not yet approved by both sides, frees its amount and matches both sides again |

## Request and response examples

### `GET /health`

Request:

```bash
curl http://localhost:3000/health
```

Response (`200`):

```json
{ "status": "ok" }
```

### `POST /sign-in`

Request:

```bash
curl -c cookies.txt -X POST http://localhost:3000/sign-in -H "Content-Type: application/json" -d '{"countryId": "9", "password": "give us 100 please", "useCookie": true}'
```

Response (`200`), with the `session` cookie:

```json
{ "id": "9", "name": "Argentina" }
```

A wrong country or password gets `401` with the code `wrong_credentials`, and no token.

### `GET /session`

Request:

```bash
curl -b cookies.txt http://localhost:3000/session
```

Response (`200`):

```json
{ "id": "9", "name": "Argentina" }
```

### `POST /session/cookie`

Request:

```bash
curl -c cookies.txt -X POST http://localhost:3000/session/cookie -H "Authorization: Bearer <token>"
```

Response (`200`), with the `session` cookie and no `X-Session-Token`:

```json
{ "id": "9", "name": "Argentina" }
```

### `POST /sign-out`

Request:

```bash
curl -b cookies.txt -c cookies.txt -X POST http://localhost:3000/sign-out
```

Response (`204`): no body, and a `session` cookie that has already expired.

### `PUT /countries/:countryId/password`

Request:

```bash
curl -b cookies.txt -X PUT http://localhost:3000/countries/9/password -H "Content-Type: application/json" -d '{"currentPassword": "give us 100 please", "newPassword": "a new password"}'
```

Response (`200`):

```json
{ "id": "9", "name": "Argentina" }
```

A wrong current password gets `401` with the code `wrong_credentials`, and a new password under 8 characters gets `400`.

### `GET /countries`

Request:

```bash
curl http://localhost:3000/countries
```

Response (`200`):

```json
[
  { "id": "2", "name": "Afghanistan" },
  { "id": "3", "name": "Albania" }
]
```

### `GET /countries/:countryId/expected-imports`

Request:

```bash
curl -b cookies.txt http://localhost:3000/countries/1/expected-imports
```

Response (`200`):

```json
[
  {
    "id": "221",
    "productId": "221",
    "productName": "Almonds, in shell",
    "recommendedAmount": 7,
    "orderedAmount": 50,
    "receivedAmount": 30,
    "yearlyImports": [3, 6, 10]
  }
]
```

### `GET /countries/:countryId/export-availability`

Request:

```bash
curl -b cookies.txt http://localhost:3000/countries/9/export-availability
```

Response (`200`):

```json
[
  {
    "id": "15",
    "productId": "15",
    "productName": "Wheat",
    "availableAmount": 18510280,
    "recommendedAmount": 15639765,
    "offeredAmount": 0,
    "orderedAmount": 0,
    "yearlyExports": [12555860, 15853154, 18510280]
  }
]
```

### `GET /products`

Request:

```bash
curl -b cookies.txt http://localhost:3000/products
```

Response (`200`):

```json
[
  { "id": "1907", "name": "Alcoholic Beverages" },
  { "id": "221", "name": "Almonds, in shell" }
]
```

### `POST /orders`

Request:

```bash
curl -b cookies.txt -X POST http://localhost:3000/orders -H "Content-Type: application/json" -d '{"userId":"1","productId":"15","amount":500}'
```

Response (`201`), when an offer of 300 was waiting:

```json
{
  "id": "2",
  "userId": "1",
  "productId": "15",
  "amount": 500,
  "proposedAmount": 300,
  "approvedAmount": 0,
  "unmatchedAmount": 200,
  "status": "open",
  "createdAt": "2026-12-13T14:38:30.519Z",
  "cancelledAt": null
}
```

### `PUT /orders/total`

`PUT /offers/total` works the same way for a country's offers, with the amount sent as the lowest total.

Request:

```bash
curl -b cookies.txt -X PUT http://localhost:3000/orders/total -H "Content-Type: application/json" -d '{"userId": "9", "productId": "15", "amount": 50}'
```

Response (`200`):

```json
{ "userId": "9", "productId": "15", "amount": 50, "minimumAmount": 40, "cancelledDealIds": ["8b8afa1e-4831-43cb-a6aa-5a7753b133d5"] }
```

Lowering takes the amount off the country's open orders, newest first: first what no deal holds, then proposed deals, which are deleted. Approved deals are never touched. A total below `minimumAmount` gets `400` with the code `amount_too_low`.

### `GET /orders`

Request:

```bash
curl -b cookies.txt "http://localhost:3000/orders?userId=1&status=open"
```

Response (`200`):

```json
[
  {
    "id": "2",
    "userId": "1",
    "productId": "15",
    "amount": 500,
    "proposedAmount": 300,
    "approvedAmount": 0,
    "unmatchedAmount": 200,
    "status": "open",
    "createdAt": "2026-12-13T14:38:30.519Z",
    "cancelledAt": null
  }
]
```

### `GET /orders/:id`

Request:

```bash
curl -b cookies.txt http://localhost:3000/orders/2
```

Response (`200`):

```json
{
  "id": "2",
  "userId": "1",
  "productId": "15",
  "amount": 500,
  "proposedAmount": 300,
  "approvedAmount": 0,
  "unmatchedAmount": 200,
  "status": "open",
  "createdAt": "2026-12-13T14:38:30.519Z",
  "cancelledAt": null
}
```

### `DELETE /orders/:id`

Request:

```bash
curl -b cookies.txt -X DELETE http://localhost:3000/orders/2
```

Response (`200`):

```json
{
  "id": "2",
  "userId": "1",
  "productId": "15",
  "amount": 500,
  "proposedAmount": 0,
  "approvedAmount": 0,
  "unmatchedAmount": 500,
  "status": "cancelled",
  "createdAt": "2026-12-13T14:38:30.519Z",
  "cancelledAt": "2026-12-13T14:40:02.114Z"
}
```

### `POST /offers`

Request:

```bash
curl -b cookies.txt -X POST http://localhost:3000/offers -H "Content-Type: application/json" -d '{"userId":"9","productId":"15","amount":300}'
```

Response (`201`), when no order was waiting:

```json
{
  "id": "1",
  "userId": "9",
  "productId": "15",
  "amount": 300,
  "proposedAmount": 0,
  "approvedAmount": 0,
  "unmatchedAmount": 300,
  "status": "open",
  "createdAt": "2026-12-13T14:38:30.477Z",
  "cancelledAt": null
}
```

### `GET /offers`

Request:

```bash
curl -b cookies.txt "http://localhost:3000/offers?productId=15"
```

Response (`200`), after the order above arrived:

```json
[
  {
    "id": "1",
    "userId": "9",
    "productId": "15",
    "amount": 300,
    "proposedAmount": 300,
    "approvedAmount": 0,
    "unmatchedAmount": 0,
    "status": "open",
    "createdAt": "2026-12-13T14:38:30.477Z",
    "cancelledAt": null
  }
]
```

### `GET /offers/:id`

Request:

```bash
curl -b cookies.txt http://localhost:3000/offers/1
```

Response (`200`):

```json
{
  "id": "1",
  "userId": "9",
  "productId": "15",
  "amount": 300,
  "proposedAmount": 300,
  "approvedAmount": 0,
  "unmatchedAmount": 0,
  "status": "open",
  "createdAt": "2026-12-13T14:38:30.477Z",
  "cancelledAt": null
}
```

### `DELETE /offers/:id`

Request:

```bash
curl -b cookies.txt -X DELETE http://localhost:3000/offers/1
```

Response (`200`):

```json
{
  "id": "1",
  "userId": "9",
  "productId": "15",
  "amount": 300,
  "proposedAmount": 0,
  "approvedAmount": 0,
  "unmatchedAmount": 300,
  "status": "cancelled",
  "createdAt": "2026-12-13T14:38:30.477Z",
  "cancelledAt": "2026-12-13T14:40:02.114Z"
}
```

### `GET /deals`

Request:

```bash
curl -b cookies.txt "http://localhost:3000/deals?userId=1&status=proposed"
```

Response (`200`):

```json
[
  {
    "id": "57dd2351-f31e-4407-bf6f-4c91f7b9228b",
    "productId": "15",
    "orderId": "2",
    "offerId": "1",
    "importerId": "1",
    "exporterId": "9",
    "amount": 300,
    "status": "proposed",
    "importerApproved": false,
    "exporterApproved": false,
    "rejectedBy": null,
    "createdAt": "2026-12-13T14:38:30.519Z",
    "expiresAt": "2026-12-14T14:38:30.519Z",
    "resolvedAt": null
  }
]
```

### `GET /deals/:id`

Request:

```bash
curl -b cookies.txt http://localhost:3000/deals/57dd2351-f31e-4407-bf6f-4c91f7b9228b
```

Response (`200`):

```json
{
  "id": "57dd2351-f31e-4407-bf6f-4c91f7b9228b",
  "productId": "15",
  "orderId": "2",
  "offerId": "1",
  "importerId": "1",
  "exporterId": "9",
  "amount": 300,
  "status": "proposed",
  "importerApproved": false,
  "exporterApproved": false,
  "rejectedBy": null,
  "createdAt": "2026-12-13T14:38:30.519Z",
  "expiresAt": "2026-12-14T14:38:30.519Z",
  "resolvedAt": null
}
```

### `POST /deals/:id/approve`

Request:

```bash
curl -b cookies.txt -X POST http://localhost:3000/deals/57dd2351-f31e-4407-bf6f-4c91f7b9228b/approve -H "Content-Type: application/json" -d '{"userId":"9"}'
```

Response (`200`), when the importer had already approved:

```json
{
  "id": "57dd2351-f31e-4407-bf6f-4c91f7b9228b",
  "productId": "15",
  "orderId": "2",
  "offerId": "1",
  "importerId": "1",
  "exporterId": "9",
  "amount": 300,
  "status": "approved",
  "importerApproved": true,
  "exporterApproved": true,
  "rejectedBy": null,
  "createdAt": "2026-12-13T14:38:30.519Z",
  "expiresAt": "2026-12-14T14:38:30.519Z",
  "resolvedAt": "2026-12-13T14:38:30.828Z"
}
```

### `POST /deals/:id/reject`

Either side can reject until both have approved, also after approving. The deal is deleted, so `GET /deals/:id` then answers `404`.

Request:

```bash
curl -b cookies.txt -X POST http://localhost:3000/deals/57dd2351-f31e-4407-bf6f-4c91f7b9228b/reject -H "Content-Type: application/json" -d '{"userId":"9"}'
```

Response (`200`):

```json
{
  "id": "57dd2351-f31e-4407-bf6f-4c91f7b9228b",
  "productId": "15",
  "orderId": "2",
  "offerId": "1",
  "importerId": "1",
  "exporterId": "9",
  "amount": 300,
  "status": "rejected",
  "importerApproved": false,
  "exporterApproved": false,
  "rejectedBy": "9",
  "createdAt": "2026-12-13T14:38:30.519Z",
  "expiresAt": "2026-12-14T14:38:30.519Z",
  "resolvedAt": "2026-12-13T14:38:30.828Z"
}
```

## Data models

### ListingRequest

The body of `POST /orders` and `POST /offers`.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `userId` | string or integer | No | Country that imports or exports; must be the session's country, which is the default |
| `productId` | string or integer | Yes | Product to import or export |
| `amount` | integer | Yes | Tonnes ordered or offered, from 1 to 1000000000000 |

### ListingTotalRequest

The body of `PUT /orders/total` and `PUT /offers/total`. The response is a ListingTotal.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `userId` | string or integer | No | Country that imports or exports; must be the session's country, which is the default |
| `productId` | string or integer | Yes | Product to import or export |
| `amount` | integer | Yes | New total of the country's open orders or offers of the product, from 0 to 1000000000000 |

### ListingTotal

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `userId` | string | Yes | Country that imports or exports |
| `productId` | string | Yes | Product to import or export |
| `amount` | integer | Yes | The total after the change |
| `minimumAmount` | integer | Yes | Tonnes already received (orders) or sent (offers) in approved deals; the lowest total allowed |
| `cancelledDealIds` | array of string | Yes | Proposed deals that lowering cancelled and deleted |

### PasswordChange

The body of `PUT /countries/:countryId/password`. The response is a Country.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `currentPassword` | string | Yes | The country's current password, as typed |
| `newPassword` | string | Yes | The new password, 8 to 256 characters |

### SignInRequest

The body of `POST /sign-in`. The response is a Country.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `countryId` | string or integer | Yes | Country that signs in |
| `password` | string | Yes | The password as typed, 1 to 256 characters |
| `useCookie` | boolean | No | `true` sends the token in the `session` cookie, `false` (the default) in the `X-Session-Token` header |

### DealAnswer

The optional body of `POST /deals/:id/approve` and `POST /deals/:id/reject`.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `userId` | string or integer | No | The deal's importer or exporter who answers; must be the session's country, which is the default |

### Listing

An order or an offer in a response.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | Yes | Identifier of the order or offer (its `TradeOfferID`) |
| `userId` | string | Yes | Country that placed it |
| `productId` | string | Yes | Product to import or export |
| `amount` | integer | Yes | Tonnes ordered or offered; lowering a total can reduce it, never below `approvedAmount` |
| `proposedAmount` | integer | Yes | Tonnes in deals that wait for approval |
| `approvedAmount` | integer | Yes | Tonnes in deals that both sides approved |
| `unmatchedAmount` | integer | Yes | Tonnes that no deal holds |
| `status` | string | Yes | `open`, `filled` (approved deals cover the whole amount) or `cancelled` |
| `createdAt` | string | Yes | When it was placed, as an ISO 8601 time |
| `cancelledAt` | string or null | Yes | When it was cancelled, if it was |

### Deal

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | Yes | Identifier of the deal (a UUID) |
| `productId` | string | Yes | Product the deal moves |
| `orderId` | string | Yes | Order the deal fills |
| `offerId` | string | Yes | Offer the deal takes from |
| `importerId` | string | Yes | Country that placed the order |
| `exporterId` | string | Yes | Country that placed the offer |
| `amount` | integer | Yes | Tonnes in the deal |
| `status` | string | Yes | `proposed`, `approved`, `rejected` or `expired` |
| `importerApproved` | boolean | Yes | Whether the importer has approved |
| `exporterApproved` | boolean | Yes | Whether the exporter has approved |
| `rejectedBy` | string or null | Yes | Country that rejected the deal, or that cancelled its order or offer |
| `createdAt` | string | Yes | When the deal was proposed, as an ISO 8601 time |
| `expiresAt` | string | Yes | When the deal expires unless both sides have approved |
| `resolvedAt` | string or null | Yes | When the deal was approved, rejected or expired |

### Country and Product

An item of `GET /countries` or `GET /products`, or the answer of `POST /sign-in`, `GET /session`, `POST /session/cookie` and `PUT /countries/:countryId/password`.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | Yes | Id in the `Countries` or `Products` table |
| `name` | string | Yes | Name of the country or product |

### ExpectedImport

An item of `GET /countries/:countryId/expected-imports`, one per product the country imported. Amounts are whole tonnes. Each product uses its own latest years in the data.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | Yes | Same as `productId` |
| `productId` | string | Yes | The product |
| `productName` | string | Yes | Name of the product |
| `recommendedAmount` | integer | Yes | Average import of the 5 latest years (all years when fewer), rounded up |
| `orderedAmount` | integer | Yes | Sum of the country's orders that are not cancelled |
| `receivedAmount` | integer | Yes | Sum of the country's approved imports in `TradeHistory` |
| `yearlyImports` | array of integer | Yes | Tonnes imported per year, oldest first, 0 for a year without data |

### ExportAvailability

An item of `GET /countries/:countryId/export-availability`, one per product the country produced. Amounts are whole tonnes. Each product uses its own latest years in the data.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | Yes | Same as `productId` |
| `productId` | string | Yes | The product |
| `productName` | string | Yes | Name of the product |
| `availableAmount` | integer | Yes | Production of the latest year, rounded up |
| `recommendedAmount` | integer | Yes | Average production of the 5 latest years (all years when fewer), rounded up |
| `offeredAmount` | integer | Yes | Sum of the country's offers that are not cancelled |
| `orderedAmount` | integer | Yes | Sum of the country's approved exports in `TradeHistory` |
| `yearlyExports` | array of integer | Yes | Tonnes produced per year, oldest first, 0 for a year without data |

## Error format and codes

```json
{
  "error": {
    "code": "deal_not_proposed",
    "message": "The deal 57dd2351-f31e-4407-bf6f-4c91f7b9228b is approved; only a proposed deal can be approved or rejected."
  }
}
```

| Status | Code | Meaning |
| --- | --- | --- |
| `400` | `invalid_request` | The body, a field or a filter is missing or invalid, or the country or product does not exist |
| `400` | `invalid_body` | The body is not valid JSON |
| `400` | `amount_too_low` | A total is below the amount already received or sent |
| `401` | `wrong_credentials` | `POST /sign-in` got a wrong country or password, or `PUT /countries/:countryId/password` a wrong current password |
| `401` | `session_expired` | The session token is missing, invalid or expired |
| `403` | `not_a_deal_party` | The session's country is neither the importer nor the exporter of the deal |
| `403` | `not_your_country` | The request names another country, or its order or offer |
| `404` | `not_found` | No such order, offer, deal or route |
| `409` | `deal_not_proposed` | The deal is already approved, rejected or expired |
| `409` | `listing_not_open` | The order or offer is already filled or cancelled |
| `413` | `invalid_body` | The body is larger than 100 kB |
| `415` | `invalid_body` | The body uses an encoding the server cannot read |
| `500` | `internal_error` | An unexpected error, such as a lost database connection; the details are in the server log |

## Environment variables

`npm start`, `npm run dev` and `npm test` read them from `server_api/.env` when it exists; see `.env.example`.

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `DB_ALLOW_PUBLIC_KEY_RETRIEVAL` | No | `false` | `true` lets the driver fetch MySQL's RSA key to sign in without TLS; only for the local Docker database |
| `DB_HOST` | Yes | No default | Host of the MySQL server; without it the database tests are skipped |
| `DB_NAME` | Yes | No default | Database that holds the tables, `DBWorkshop` |
| `DB_PASSWORD` | Yes | No default | Password of `DB_USER` |
| `DB_PORT` | No | `3306` | Port of the MySQL server; `3307` for the Docker database from the host |
| `DB_USER` | Yes | No default | MySQL user the server signs in as |
| `DEAL_APPROVAL_TIMEOUT_SECONDS` | No | `86400` | How long both sides have to approve a proposed deal before it expires |
| `EXPIRY_CHECK_INTERVAL_SECONDS` | No | `60` | How often the server expires overdue deals |
| `PORT` | No | `3000` | Port the server listens on |
| `SESSION_SECRET` | Yes | No default | Key that signs the session tokens, at least 32 characters; keep it secret |
| `SESSION_TIMEOUT_SECONDS` | No | `300` | How long a session token stays valid after it is issued or renewed |

## Dependencies on other services

| Service | Purpose | Configured by |
| --- | --- | --- |
| MySQL (`db` in `compose.yaml`) | Holds the trade data, orders, offers, deals and trade history | `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` |
