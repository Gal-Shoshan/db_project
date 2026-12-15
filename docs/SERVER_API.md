# The API server

How `server_api/` works inside: its layers, its files, the endpoints the web app calls, and how the matcher turns orders and offers into deals. For how to run the server and examples of each request and response, see [server_api/README.md](../server_api/README.md). The tables it uses are in [SCHEMA.md](SCHEMA.md). The SQL queries it runs on them are in `src/database/queries.sql`, and [QUERIES.md](QUERIES.md) explains each one.

## Overview

`server_api` is an Express server written in Node.js. It is the web app's only source of data. It signs countries in, serves their import and export figures, and runs the matcher. The matcher pairs import orders with export offers and proposes deals that both sides must approve. All data lives in MySQL, so a restart loses nothing.

A request passes through four layers. Middleware reads the session token. A route checks the request and calls a service. The service applies the rules. Only the DB service sends SQL to the database, and it takes every query from `queries.sql`. A timer in the server also calls the matcher, to expire deals nobody answered in time.

```mermaid
flowchart LR
    web["Web app"] -->|"HTTP, /api"| mw["Middleware<br/>session token"]
    mw --> routes["Routes<br/>check the request"]
    routes --> services["Services<br/>the rules"]
    timer["Expiry timer"] --> services
    services --> db["DB service<br/>one function per query"]
    sql["queries.sql<br/>the named queries"] -.->|"read once at startup"| db
    db --> mysql[("MySQL<br/>DBWorkshop")]
```

In Docker, the web app's nginx forwards `/api` to the server, and in development Vite does. The server itself listens on port 3000.

## Structure

```text
server_api/
├── Dockerfile                  Builds the server's image and checks /health
├── package.json                Dependencies and npm scripts
├── .env.example                Example settings for running outside Docker
├── migrations/
│   └── load_tables.sql         Loads the CSV files when the database is created
└── src/
    ├── index.js                Starts everything: settings, queries, database, services, the app and the expiry timer
    ├── app.js                  Builds the Express app: JSON, session reader, routes, error handlers
    ├── config.js               Reads the settings from environment variables
    ├── errors.js               The error codes the server answers with
    ├── database/
    │   ├── connection.js       Opens the MySQL connection pool
    │   ├── dbService.js        The only file that runs SQL, by name from queries.sql; also runs transactions
    │   ├── queries.sql         Every SQL query the server runs, grouped by topic
    │   └── queryFile.js        Reads the named queries from queries.sql
    ├── middleware/
    │   ├── session.js          Reads, renews and requires the session token
    │   └── errorHandlers.js    Turns errors into JSON answers with an HTTP status
    ├── models/
    │   ├── listing.js          An order or offer, and how much of it deals hold
    │   └── deal.js             A deal and its statuses
    ├── routes/                 One file per group of endpoints (see the next section)
    ├── schemas/
    │   └── requestSchemas.js   Checks request bodies, paths and filters
    ├── services/
    │   ├── accountService.js   Sign-in and password changes
    │   ├── sessionTokens.js    Issues and checks signed session tokens
    │   ├── passwords.js        Hashes and checks passwords with scrypt
    │   ├── tradeDataService.js Countries, products, and import and export figures
    │   ├── matcherService.js   The matcher: orders, offers and deals
    │   ├── planDeals.js        Works out which deals to propose
    │   └── planLowering.js     Works out what a lowered total takes away
    └── testing/
        └── testDatabase.js     Gives each database test a transaction that is rolled back
```

Tests sit next to the code they test, as `*.test.js` files.

## Services provided to the application

"Session" says whether the endpoint needs a signed-in country. Where it says "own country", any country id in the path or body must be the signed-in country, or the server answers `403`. "Not used by the web app" means the endpoint exists, but no page calls it.

### Server health

| Endpoint | What it does | Session | Used by |
| --- | --- | --- | --- |
| `GET /health` | Says the server is up. | No | Not used by the web app. The Docker image's health check calls it. |

### Sessions and sign-in

| Endpoint | What it does | Session | Used by |
| --- | --- | --- | --- |
| `POST /sign-in` | Checks a country's password and starts a session, in a cookie or a header. | No | Sign-in page, Sign in button |
| `GET /session` | Returns the signed-in country. | Yes | Any page load with a session cookie, to stay signed in |
| `POST /session/cookie` | Moves a session from the header into a cookie. | Yes | Cookie notice, when the user accepts cookies while signed in |
| `POST /sign-out` | Clears the session cookie. | No | Log out, in the top bar |
| `PUT /countries/:countryId/password` | Checks the current password, then stores the new one. | Yes, own country | Profile window, set-password form |

### Countries and products

| Endpoint | What it does | Session | Used by |
| --- | --- | --- | --- |
| `GET /countries` | Lists every country. | No | Sign-in page country list; Deal proposals pages, for partner names |
| `GET /products` | Lists every product. | Yes | Deal proposals pages, for product names |

### Import and export amounts

| Endpoint | What it does | Session | Used by |
| --- | --- | --- | --- |
| `GET /countries/:countryId/expected-imports` | Lists each product the country imports, with recommended, ordered and received amounts and its yearly history. | Yes, own country | Import, Expected Import page |
| `GET /countries/:countryId/export-availability` | Lists each product the country produces, with available, recommended, offered and shipped amounts and its yearly history. The page shows the shipped amount as "Ordered amount". | Yes, own country | Export, Export Availability page |

### Orders and offers

Each endpoint below exists twice, under `/orders` for import orders and under `/offers` for export offers, and works the same way for both.

| Endpoint | What it does | Session | Used by |
| --- | --- | --- | --- |
| `POST /orders`, `POST /offers` | Places an order or offer and proposes the deals it makes possible. | Yes, own country | Not used by the web app |
| `GET /orders`, `GET /offers` | Lists the country's orders or offers, oldest first, with how much deals hold. | Yes, own country | Not used by the web app |
| `GET /orders/:id`, `GET /offers/:id` | Returns one of the country's orders or offers. | Yes, own country | Not used by the web app |
| `DELETE /orders/:id`, `DELETE /offers/:id` | Cancels an open order or offer. | Yes, own country | Not used by the web app |
| `PUT /orders/total`, `PUT /offers/total` | Sets the country's total ordered or offered of one product, raising or lowering it. | Yes, own country | Order dialog on the Expected Import page; offer dialog on the Export Availability page |

### Deals

| Endpoint | What it does | Session | Used by |
| --- | --- | --- | --- |
| `GET /deals` | Lists this year's deals in which the country imports or exports. | Yes, own country | Import and Export Deal Proposals pages |
| `GET /deals/:id` | Returns one deal of the country. | Yes, a side of the deal | Not used by the web app |
| `POST /deals/:id/approve` | Approves a proposed deal for the country's side. | Yes, a side of the deal | Deal Proposals pages, confirm button |
| `POST /deals/:id/reject` | Rejects a proposed deal and deletes it. | Yes, a side of the deal | Deal Proposals pages, reject button |

Any other path answers `404`. Every error comes back as JSON with a code and a message. [server_api/README.md](../server_api/README.md) lists the codes.

## How each service is implemented

### Sessions and sign-in

Routes: `routes/sessionRoutes.js` and `routes/accountRoutes.js`. `AccountService` in `services/accountService.js` reads the country's stored hash, and `services/passwords.js` checks the typed password against it with scrypt. A wrong country and a wrong password get the same answer.

A new password is hashed with a new random salt. It is stored only if the old hash is still in place, so two changes at the same moment can't overwrite each other.

`SessionTokens` in `services/sessionTokens.js` issues the session token. It holds only the country id and an expiry time, signed with `SESSION_SECRET`, so the server keeps no session data. `createSessionReader` in `middleware/session.js` reads the token on every request and sends back a renewed one. `requireSession` refuses a request without a valid token. `requireOwnCountry` refuses one that names another country.

### Countries, products, and import and export amounts

Routes: `routes/countryRoutes.js` and `routes/productRoutes.js`. `TradeDataService` in `services/tradeDataService.js` reads only and changes nothing. `listExpectedImports` and `listExportAvailability` each run a few queries and join the results per product. They round recommended and available amounts up to whole tonnes, and fill a 0 for any year without data in the yearly history.

### Orders, offers and deals

Routes: `routes/listingRoutes.js`, used once for `/orders` and once for `/offers`, and `routes/dealRoutes.js`. Each route checks its input with `schemas/requestSchemas.js`, then calls one method of `MatcherService` in `services/matcherService.js`. The next section explains how the matcher works.

### The SQL queries

Every SQL query the server runs is in `database/queries.sql`, grouped by topic. Each query has a `-- name:` line with its name and one comment line that says what it does. The SQL is written exactly as the server sends it, with `?` placeholders and no schema prefix.

- **Loading.** `index.js` calls `loadQueries` from `database/dbService.js` once, before it connects. `database/queryFile.js` reads the file and splits it at the `-- name:` lines.
- **Startup checks.** The server stops with a clear message if the file is missing, if a name appears twice or has no SQL under it, or if a query the DB service needs is not in the file.
- **Running.** Each DB service function runs the query with its own name as a prepared statement. The three savepoint queries are sent as plain statements, because MySQL can't prepare them.
- **Tests.** The tests load the file the same way. `database/dbService.test.js` checks that every function runs a query from the file, and that the file holds no query the service doesn't run.

[QUERIES.md](QUERIES.md) explains each query and what runs it.

### Errors

A service throws a `MatcherError` (`errors.js`) with a code such as `not_found` or `amount_too_low`. `handleError` in `middleware/errorHandlers.js` turns it into the matching HTTP status. Any other error becomes `500` with the code `internal_error`.

## The matcher

The matcher lives in `services/matcherService.js`, with two planning helpers: `services/planDeals.js` and `services/planLowering.js`. It never keeps data in memory between requests. It reads what it needs from the database each time.

### How orders and offers are stored and queued

- An order and an offer are both a "listing". Each one is a row of `TradeOffer`: an order has `ImporterId` set, and an offer has `ExporterID` set. Each also has a row of `TradeOfferQueue` with its queue position, when it was placed, and when it was cancelled.
- A new listing goes to the end of one shared queue. Its id and queue position are the highest ones so far plus 1.
- A listing's amount stays as placed. How much of it is taken comes from its deals: proposed and approved deals both hold their amount. What is left is the unmatched amount.
- A listing is cancelled once its cancellation time is set. It is filled once approved deals cover its whole amount. Otherwise it is open. Listings are never deleted.

### How and when deals are proposed

The matcher looks for new deals for one product each time something about that product changes:

- a listing is placed;
- a total is set;
- a listing is cancelled;
- a deal is rejected;
- a deal expires.

`#proposeDeals` reads the product's orders, offers, deals and rejected pairs. It then keeps the listings that are not cancelled and still have an unmatched amount, in queue order.

An order and an offer may be paired only if they belong to different countries. They also must not have had a deal together that was rejected or that expired.

`planDeals` then plans the deals:

- Orders are served in queue order.
- Each order takes from the earliest offer that can give it something.
- An order can split its amount over several offers, and an offer over several orders.
- When a later order can only use an offer an earlier order already planned to use, the earlier order moves to another offer and keeps its full amount.
- This way, as much as possible is matched, and an earlier order never gets less so that a later one can get more.

Each planned deal is stored in `TradeProposal` with the status `proposed`, neither side approved yet, and an expiry time. The expiry time is one day later by default (`DEAL_APPROVAL_TIMEOUT_SECONDS`).

### Two-sided approval

`POST /deals/:id/approve` marks the country's side as approved. The deal stays `proposed` until the other side approves too. When the second side approves, in one transaction:

- the deal becomes `approved` and gets its resolution time;
- `recordTrade` adds its amount to `TradeHistory`, the running total from that exporter to that importer for that product.

An approved deal is final. Cancelling a listing or lowering a total never touches it. The amounts in `TradeHistory` are the "Amount received" on the Expected Import page and the "Ordered amount" on the Export Availability page. They are also the lowest total a country can set.

### Rejection, expiry and lowering an amount

**Rejecting a deal** (`POST /deals/:id/reject`). Either side can reject while the deal is proposed, even after approving it. The deal's order and offer are saved in `RejectedTradePair`, and the deal row is deleted. The order and the offer keep their amounts and their queue positions. The freed amount is matched again right away, but never between these two.

**Expiry**. A timer runs `expireOverdueDeals` every 60 seconds by default (`EXPIRY_CHECK_INTERVAL_SECONDS`). Every proposed deal past its expiry time becomes `expired`. A side that had not approved moves its order or offer to the end of the queue. A side that approved keeps its place.

The freed amounts are matched again, but this pair is not proposed again. A deal that someone answers after its time has passed expires at that moment, and the answer is refused.

**Lowering a total** (`PUT /orders/total`, `PUT /offers/total`). The total can't go below what the country already received (orders) or shipped (offers) in approved deals. `planLowering` then takes the amount off the country's listings of that product, newest first:

1. It takes the unmatched amounts.
2. If that isn't enough, it cancels proposed deals, newest first. A cancelled deal is deleted, and no rejected pair is saved.
3. A listing that drops to 0 is cancelled. Any other listing keeps its queue position with a smaller amount.

A cancelled deal frees its whole amount, including any part that the lowering didn't need. That part, and the partner's freed amount, are matched again. Raising a total places a new listing for the difference, at the end of the queue.

**Cancelling a listing** (`DELETE /orders/:id`, `DELETE /offers/:id`, not used by the web app). The listing gets its cancellation time. Its proposed deals become `rejected` and stay stored. Its approved deals stay as they are. The partners' freed amounts are matched again.

```mermaid
stateDiagram-v2
    [*] --> Proposed: matcher pairs an order and an offer
    Proposed --> Proposed: one side approves
    Proposed --> Approved: the second side approves, and the amount goes into TradeHistory
    Proposed --> Expired: approval time passes
    Proposed --> Rejected: its order or offer is cancelled
    Proposed --> Deleted: a side rejects it, or a lowered total cancels it
    Approved --> [*]
    Expired --> [*]
    Rejected --> [*]
    Deleted --> [*]
```

"Deleted" is not a status. The deal's row is removed. A side that rejects still gets the deal back in the answer, with the status `rejected`.

### How it stays consistent

- **Transactions.** Every change runs in one database transaction, through `transaction` in `database/dbService.js`. If any step fails, the whole change is rolled back. Reads such as `GET /deals` run without a transaction.
- **The lock.** `MatcherService` puts every change in a queue (`#write`). Each change starts only after the one before it has finished. So two requests can't hand out the same id, or match the same tonnes twice. The queue lives in the server's memory, so it only covers changes made through one server process.
- **The expiry timer.** It goes through the same queue and transaction as any other change. A failed run is logged, and the next run tries again. Answering a deal also checks its expiry time, so a late answer is refused even if the timer hasn't run yet.
- **The database's own checks.** Foreign keys reject an unknown country or product, and the server answers `400`. A deal is deleted only while it is still `proposed`. A password changes only if the old hash is still stored.
