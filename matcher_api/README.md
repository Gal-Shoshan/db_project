# matcher_api

Matches import orders with export offers of the same product and proposes deals that both sides must approve.

## Overview

Users place import orders and export offers. The service pairs them per product into proposed deals, and a deal is final once the importer and the exporter both approve it. Other backend services call it over HTTP. It keeps all data in memory, so a restart clears it.

How it matches:

- An order can get deals with several exporters, and an offer with several importers. A deal can cover part of each.
- A proposed deal holds its amount exactly like an approved one, so nobody gets more than they ordered or offered.
- Rejecting or expiring a deal frees its amount, and both sides are matched again, but not with each other.
- The longest-waiting order and offer are served first. Ordering more means placing a new order, at the end of the queue.
- It fills as much as possible: an earlier order moves to another offer when that lets a later order be filled too.
- A side that lets a deal expire without answering moves to the end of the queue.
- A user is never matched with themself.

## Tech stack

| Component | Technology | Version |
| --- | --- | --- |
| Language | JavaScript | ES modules |
| Runtime | Node.js | 24 (`node:24-alpine` in Docker) |
| Framework | Express | 5.3.0 |
| Storage | In memory | Not applicable |
| Tests | Node.js test runner | Built into Node.js |
| Linting | ESLint | 10.17.0 |

## How to run

### Local

In `matcher_api/`, install the dependencies. Run it once, and again when `package.json` changes.

```bash
npm install
```

Start the server with reload on every save. It prints `Matcher server listening on port 3000.`; Ctrl+C stops it.

```bash
npm run dev
```

Start the server without reload, as the Docker image does. Ctrl+C stops it.

```bash
npm start
```

### Docker

From the project folder, build and start the whole system; the matcher is at `http://localhost:3000`. Ctrl+C stops it.

```bash
docker compose up --build
```

Build and start only the matcher, in the background.

```bash
docker compose up --build -d matcher_api
```

Stop and remove only the matcher's container.

```bash
docker compose rm -sf matcher_api
```

## Base URL and port

| Environment | Base URL | Port |
| --- | --- | --- |
| Local | `http://localhost:3000` | `3000` |
| Docker Compose | `http://localhost:3000` | `3000` |

The `PORT` environment variable sets the port. Its default is `3000`.

## Authentication

None. The service trusts its callers and takes the acting user from `userId` in the request, so only other backend services should reach it.

## Protocol

| Protocol | Transport | Format |
| --- | --- | --- |
| REST | HTTP/1.1 | JSON |

## Endpoints

User and product ids are strings. A whole number is also accepted and is returned as a string.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Says whether the server is up |
| `POST` | `/orders` | Places an import order and proposes the deals it makes possible |
| `GET` | `/orders` | Lists orders, oldest first; filters: `userId`, `productId`, `status` |
| `GET` | `/orders/:id` | Returns one order |
| `DELETE` | `/orders/:id` | Cancels an open order: rejects its proposed deals, keeps its approved deals |
| `POST` | `/offers` | Places an export offer and proposes the deals it makes possible |
| `GET` | `/offers` | Lists offers, oldest first; filters: `userId`, `productId`, `status` |
| `GET` | `/offers/:id` | Returns one offer |
| `DELETE` | `/offers/:id` | Cancels an open offer: rejects its proposed deals, keeps its approved deals |
| `GET` | `/deals` | Lists deals, oldest first; filters: `userId` (either side), `productId`, `status` |
| `GET` | `/deals/:id` | Returns one deal |
| `POST` | `/deals/:id/approve` | Approves a proposed deal for one side; approved once both sides have |
| `POST` | `/deals/:id/reject` | Rejects a proposed deal, frees its amount and matches both sides again |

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

### `POST /orders`

Request:

```bash
curl -X POST http://localhost:3000/orders -H "Content-Type: application/json" -d '{"userId":"100","productId":"15","amount":500}'
```

Response (`201`), when an offer of 300 was waiting:

```json
{
  "id": "1b23b9ab-817d-4bb0-a7e7-34fa18decdb3",
  "userId": "100",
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

### `GET /orders`

Request:

```bash
curl "http://localhost:3000/orders?userId=100&status=open"
```

Response (`200`):

```json
[
  {
    "id": "1b23b9ab-817d-4bb0-a7e7-34fa18decdb3",
    "userId": "100",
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
curl http://localhost:3000/orders/1b23b9ab-817d-4bb0-a7e7-34fa18decdb3
```

Response (`200`):

```json
{
  "id": "1b23b9ab-817d-4bb0-a7e7-34fa18decdb3",
  "userId": "100",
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
curl -X DELETE http://localhost:3000/orders/1b23b9ab-817d-4bb0-a7e7-34fa18decdb3
```

Response (`200`):

```json
{
  "id": "1b23b9ab-817d-4bb0-a7e7-34fa18decdb3",
  "userId": "100",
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
curl -X POST http://localhost:3000/offers -H "Content-Type: application/json" -d '{"userId":"200","productId":"15","amount":300}'
```

Response (`201`), when no order was waiting:

```json
{
  "id": "5421d76b-24c1-40f7-8711-398f8be99f50",
  "userId": "200",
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
curl "http://localhost:3000/offers?productId=15"
```

Response (`200`), after the order above arrived:

```json
[
  {
    "id": "5421d76b-24c1-40f7-8711-398f8be99f50",
    "userId": "200",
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
curl http://localhost:3000/offers/5421d76b-24c1-40f7-8711-398f8be99f50
```

Response (`200`):

```json
{
  "id": "5421d76b-24c1-40f7-8711-398f8be99f50",
  "userId": "200",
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
curl -X DELETE http://localhost:3000/offers/5421d76b-24c1-40f7-8711-398f8be99f50
```

Response (`200`):

```json
{
  "id": "5421d76b-24c1-40f7-8711-398f8be99f50",
  "userId": "200",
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
curl "http://localhost:3000/deals?userId=100&status=proposed"
```

Response (`200`):

```json
[
  {
    "id": "57dd2351-f31e-4407-bf6f-4c91f7b9228b",
    "productId": "15",
    "orderId": "1b23b9ab-817d-4bb0-a7e7-34fa18decdb3",
    "offerId": "5421d76b-24c1-40f7-8711-398f8be99f50",
    "importerId": "100",
    "exporterId": "200",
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
curl http://localhost:3000/deals/57dd2351-f31e-4407-bf6f-4c91f7b9228b
```

Response (`200`):

```json
{
  "id": "57dd2351-f31e-4407-bf6f-4c91f7b9228b",
  "productId": "15",
  "orderId": "1b23b9ab-817d-4bb0-a7e7-34fa18decdb3",
  "offerId": "5421d76b-24c1-40f7-8711-398f8be99f50",
  "importerId": "100",
  "exporterId": "200",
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
curl -X POST http://localhost:3000/deals/57dd2351-f31e-4407-bf6f-4c91f7b9228b/approve -H "Content-Type: application/json" -d '{"userId":"200"}'
```

Response (`200`), when the importer had already approved:

```json
{
  "id": "57dd2351-f31e-4407-bf6f-4c91f7b9228b",
  "productId": "15",
  "orderId": "1b23b9ab-817d-4bb0-a7e7-34fa18decdb3",
  "offerId": "5421d76b-24c1-40f7-8711-398f8be99f50",
  "importerId": "100",
  "exporterId": "200",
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

Request:

```bash
curl -X POST http://localhost:3000/deals/57dd2351-f31e-4407-bf6f-4c91f7b9228b/reject -H "Content-Type: application/json" -d '{"userId":"200"}'
```

Response (`200`):

```json
{
  "id": "57dd2351-f31e-4407-bf6f-4c91f7b9228b",
  "productId": "15",
  "orderId": "1b23b9ab-817d-4bb0-a7e7-34fa18decdb3",
  "offerId": "5421d76b-24c1-40f7-8711-398f8be99f50",
  "importerId": "100",
  "exporterId": "200",
  "amount": 300,
  "status": "rejected",
  "importerApproved": false,
  "exporterApproved": false,
  "rejectedBy": "200",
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
| `userId` | string or integer | Yes | User who imports or exports; at most 64 characters |
| `productId` | string or integer | Yes | Product to import or export; at most 64 characters |
| `amount` | integer | Yes | Amount ordered or offered, from 1 to 1000000000000 |

### DealAnswer

The body of `POST /deals/:id/approve` and `POST /deals/:id/reject`.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `userId` | string or integer | Yes | The deal's importer or exporter who answers |

### Listing

An order or an offer in a response.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | Yes | Identifier of the order or offer |
| `userId` | string | Yes | User who placed it |
| `productId` | string | Yes | Product to import or export |
| `amount` | integer | Yes | Amount ordered or offered; it never changes |
| `proposedAmount` | integer | Yes | Amount in deals that wait for approval |
| `approvedAmount` | integer | Yes | Amount in deals that both sides approved |
| `unmatchedAmount` | integer | Yes | Amount that no deal holds |
| `status` | string | Yes | `open`, `filled` (approved deals cover the whole amount) or `cancelled` |
| `createdAt` | string | Yes | When it was placed, as an ISO 8601 time |
| `cancelledAt` | string or null | Yes | When it was cancelled, if it was |

### Deal

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | Yes | Identifier of the deal |
| `productId` | string | Yes | Product the deal moves |
| `orderId` | string | Yes | Order the deal fills |
| `offerId` | string | Yes | Offer the deal takes from |
| `importerId` | string | Yes | User who placed the order |
| `exporterId` | string | Yes | User who placed the offer |
| `amount` | integer | Yes | Amount of the deal |
| `status` | string | Yes | `proposed`, `approved`, `rejected` or `expired` |
| `importerApproved` | boolean | Yes | Whether the importer has approved |
| `exporterApproved` | boolean | Yes | Whether the exporter has approved |
| `rejectedBy` | string or null | Yes | User who rejected the deal, or who cancelled its order or offer |
| `createdAt` | string | Yes | When the deal was proposed, as an ISO 8601 time |
| `expiresAt` | string | Yes | When the deal expires unless both sides have approved |
| `resolvedAt` | string or null | Yes | When the deal was approved, rejected or expired |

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
| `400` | `invalid_request` | The body, a field or a filter is missing or invalid |
| `400` | `invalid_body` | The body is not valid JSON |
| `403` | `not_a_deal_party` | The user is neither the importer nor the exporter of the deal |
| `404` | `not_found` | No such order, offer, deal or route |
| `409` | `deal_not_proposed` | The deal is already approved, rejected or expired |
| `409` | `listing_not_open` | The order or offer is already filled or cancelled |
| `413` | `invalid_body` | The body is larger than 100 kB |
| `415` | `invalid_body` | The body uses an encoding the server cannot read |
| `500` | `internal_error` | An unexpected error; the details are in the server log |

## Environment variables

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `DEAL_APPROVAL_TIMEOUT_SECONDS` | No | `86400` | How long both sides have to approve a proposed deal before it expires |
| `EXPIRY_CHECK_INTERVAL_SECONDS` | No | `60` | How often the server expires overdue deals |
| `PORT` | No | `3000` | Port the server listens on |

## Dependencies on other services

Not applicable.
