# SQL queries

What each SQL query in the project does, which file it lives in, and what runs it. It covers every query the server runs, the statements that create and load the database, and the few that only the tests run. This describes the code as it is now.

| | Count |
| --- | --- |
| **Queries in total** | **62** |
| In `server_api/src/database/queries.sql`, run by the DB service | 36 |
| In the database setup files, run once when the database is created | 21 |
| In `server_api/src/testing/testDatabase.js`, run only by the tests | 5 |

What counts as one query: one complete SQL statement in one of those files. These are not counted:

- `CREATE SCHEMA` at the top of `Setup_queries.txt`, which creates the database itself, not a table;
- the begin, commit and rollback commands of a transaction, which the mysql2 driver sends itself, with no SQL text in the project.

## Queries in `queries.sql`

All of these live in [`server_api/src/database/queries.sql`](../server_api/src/database/queries.sql), in the same sections and the same order as below. In the file, each query has a `-- name:` line with its name and one comment line that says what it does. The queries use `?` placeholders and table names without the `DBWorkshop.` prefix.

The server reads the file once when it starts. Each function of `server_api/src/database/dbService.js` runs the query with its own name, and the transaction helpers run the three savepoint queries. How the file is loaded is in [SERVER_API.md](SERVER_API.md#the-sql-queries).

The pages below are the web app's pages. Some endpoints exist only in the server's API and no page calls them. Those are marked "API only".

### Sign in and passwords

**R1. `findCountryPassword`**
- Does: reads one country's name and stored password hash.
- Used: `POST /sign-in` checks the typed password against the hash (sign-in page). `GET /session` and `POST /session/cookie` use it to find the signed-in country. They run when a page loads with a session cookie, and when the user accepts cookies in the cookie notice. `PUT /countries/:countryId/password` reads it to check the current password first.

**R2. `updatePasswordHash`**
- Does: stores a new password hash for one country. It changes nothing if the stored hash has changed since it was checked.
- Used: `PUT /countries/:countryId/password`, from the set-password form in the Profile window of the personal area's top bar.

### Countries and products

**R3. `listCountries`**
- Does: lists every country's id and name, by name.
- Used: `GET /countries`, the only endpoint that works without signing in. The sign-in page fills its country list from it, and the deal proposals pages use it to show partner names.

**R4. `listProducts`**
- Does: lists every product's id and name, by name.
- Used: `GET /products`, which the Deal proposals pages load to show product names.

### Import amounts

**R5. `listExpectedImports`**
- Does: for each product the country imports, gives the average import of its five latest years, the amount ordered (cancelled orders left out) and the amount received.
- Used: `GET /countries/:countryId/expected-imports`, which loads the table on the Expected import page.

**R6. `listYearlyImports`**
- Does: lists the country's imported amount of each product in each year.
- Used: the same `GET /countries/:countryId/expected-imports` call adds this yearly history to each row. The Expected import page uses it for its trend filters.

### Export amounts

**R7. `listExportAvailability`**
- Does: for each product the country produces, gives its latest year's production (the amount available) and the average of its five latest years, never more than that amount (the recommended amount).
- Used: `GET /countries/:countryId/export-availability`, which loads the table on the Export availability page.

**R8. `listYearlyProduction`**
- Does: lists the country's production of each product in each year.
- Used: the same export-availability call adds this yearly history to each row, for the page's trend filters.

**R9. `listOfferedAmounts`**
- Does: sums the country's open (not cancelled) export offers per product.
- Used: the same export-availability call. It is the "offered" amount on the Export availability page.

**R10. `listShippedAmounts`**
- Does: sums what the country has exported per product, from the trade history.
- Used: the same export-availability call. The page shows it as the amount ordered from the country.

### Orders and offers

The order dialog on the Expected import page calls `PUT /orders/total`. The offer dialog on the Export availability page calls `PUT /offers/total`. Each sets the country's total for one product. Raising the total places a new order or offer for the difference. Lowering it takes the amount off the newest ones. After every change, the matcher proposes the new deals that are now possible.

**R11. `nextTradeOfferId`**
- Does: works out the next free order or offer id, because `TradeOffer` has no auto-increment.
- Used: when an order or offer is placed: raising a total with `PUT /orders/total` or `PUT /offers/total`, or `POST /orders` and `POST /offers` (API only).

**R12. `nextQueuePosition`**
- Does: works out the next place at the end of the queue.
- Used: when an order or offer is placed (as in R11). Also when a deal expires and a side that didn't answer moves to the end of the queue (see R22).

**R13. `insertTradeOffer`**
- Does: stores a new order (importer set) or offer (exporter set) with its product and amount.
- Used: when an order or offer is placed (as in R11).

**R14. `insertTradeOfferQueue`**
- Does: stores the new order's or offer's queue place and creation time.
- Used: right after R13, in the same transaction.

**R15. `findListing`**
- Does: reads one order or offer with its queue data.
- Used: `GET /orders/:id`, `GET /offers/:id`, `DELETE /orders/:id` and `DELETE /offers/:id` (all API only).

**R16. `listOrders`**
- Does: lists orders, oldest first, optionally only one country's or one product's. A `NULL` country or product switches that filter off.
- Used: `GET /orders` (API only). `PUT /orders/total` uses it to find the country's current orders. The matcher uses it to find the waiting orders of a product, each time it looks for new deals.

**R17. `listOffers`**
- Does: the same as R16, for offers.
- Used: `GET /offers` (API only), `PUT /offers/total`, and the matcher's search for new deals.

**R18. `sumImportedAmount`**
- Does: sums what the country already received of one product in approved deals.
- Used: `PUT /orders/total`. The order dialog can't lower the total below this amount.

**R19. `sumExportedAmount`**
- Does: sums what the country already sent of one product in approved deals.
- Used: `PUT /offers/total`. The offer dialog can't lower the total below this amount.

**R20. `updateListingAmount`**
- Does: sets a new amount on one order or offer.
- Used: when lowering a total leaves an order or offer above 0 (`PUT /orders/total`, `PUT /offers/total`).

**R21. `cancelListing`**
- Does: marks an order or offer as cancelled, with the time.
- Used: `DELETE /orders/:id` and `DELETE /offers/:id` (API only). Also when lowering a total takes an order or offer down to 0 (the order and offer dialogs).

**R22. `requeueListing`**
- Does: moves an order or offer to a new queue place.
- Used: when a deal expires, its sides that didn't answer move to the end of the queue. This runs on the expiry timer (R27), or when someone confirms or rejects a deal that is already overdue.

### Deals

These serve the Deal proposals pages, Buy and Sell.

**R23. `insertProposal`**
- Does: stores a new proposed deal between one order and one offer, with the time it expires.
- Used: by the matcher, each time it finds a new pair: after an order or offer is placed, raised, lowered or cancelled, and after a deal is rejected or expires.

**R24. `findProposal`**
- Does: reads one deal.
- Used: `POST /deals/:id/approve` and `POST /deals/:id/reject`, from the confirm and reject buttons on the Deal proposals pages. Also `GET /deals/:id` (API only).

**R25. `listProposals`**
- Does: lists deals, oldest first, optionally only one country's, one product's, one status or one year's. A `NULL` value switches that filter off.
- Used: `GET /deals`, with the current year, which loads the Deal proposals pages. The matcher also uses it to read all deals of a product when it looks for new deals.

**R26. `listProposalsOfListing`**
- Does: lists the deals of one order or offer.
- Used: to work out how much of an order or offer is already in deals. This happens when orders or offers are returned (API only), when one is cancelled, and when a total is lowered from the order or offer dialog.

**R27. `listOverdueProposals`**
- Does: lists the proposed deals whose approval time has passed.
- Used: a timer in the server (`server_api/src/index.js`) runs it at a set interval and expires those deals. Note: no endpoint calls it. Its result shows on the Deal proposals pages as expired deals.

**R28. `updateProposal`**
- Does: saves a deal's status, the two sides' approvals, who rejected it and when it was settled.
- Used: `POST /deals/:id/approve` (the confirm button on the Deal proposals pages). Also cancelling an order or offer, which marks its proposed deals rejected, and expiring overdue deals.

**R29. `recordTrade`**
- Does: adds the deal's amount to the trade history between the two countries for that product.
- Used: `POST /deals/:id/approve`, when the second side confirms on the Deal proposals page. It runs in the same transaction as R28. Its totals are what R5, R10, R18 and R19 read.

**R30. `insertRejectedPair`**
- Does: stores the order and offer of a rejected deal as a pair that is never proposed again.
- Used: `POST /deals/:id/reject`, from the reject button on the Deal proposals pages.

**R31. `deleteProposal`**
- Does: deletes a deal, but only while it is still proposed.
- Used: `POST /deals/:id/reject`, right after R30. Also when lowering a total cancels proposed deals (order and offer dialogs).

**R32. `listRejectedPairs`**
- Does: lists the stored rejected pairs of one product.
- Used: by the matcher, so it never proposes those pairs again.

### Connection and transactions

**R33. `checkConnection`**
- Does: runs `SELECT 1`, which touches no table, to check that the database answers.
- Used: once when the server starts (`server_api/src/index.js`), before it listens for requests.

**R34. `createSavepoint`**
- Does: marks a savepoint in the open transaction, so a nested transaction can be undone on its own.
- Used: when a transaction starts on a DB service that is already inside a transaction. The app never does that. The server's database tests do, because each test runs inside a transaction that is rolled back at the end.

**R35. `releaseSavepoint`**
- Does: keeps the nested transaction's work and removes its savepoint.
- Used: when the nested transaction of R34 succeeds.

**R36. `rollbackToSavepoint`**
- Does: undoes the nested transaction's work, back to its savepoint.
- Used: when the nested transaction of R34 fails.

---

## Database setup

These run only when the database is created. `compose.yaml` mounts the files into MySQL's `/docker-entrypoint-initdb.d/` folder. MySQL runs them once, in the order of their mounted names (1 to 6), on the `db` container's first start with an empty `db_data` volume. They never run again unless that volume is deleted. They stay in these files because MySQL runs them from there.

### `Setup_queries.txt` (mounted as `1_schema.sql`)

**I1 to I9. Create the nine data tables**: `Countries`, `Population`, `DailyCaloriesPerCapita`, `Products`, `FoodWaste`, `Imports`, `Production`, `TradeOffer` and `TradeHistory`. Each one is a separate statement.

### `tables/trade_offer_queue.sql` (mounted as `2_trade_offer_queue.sql`)

**I10. Create `TradeOfferQueue`**: each order's or offer's queue place, creation time and cancellation time.

### `tables/trade_proposal.sql` (mounted as `3_trade_proposal.sql`)

**I11. Create `TradeProposal`**: the deals.

### `server_api/migrations/load_tables.sql` (mounted as `4_load_tables.sql`)

**I12 to I18. Load the CSV files** from `tables/` into `Countries`, `Products`, `Population`, `DailyCaloriesPerCapita`, `FoodWaste`, `Imports` and `Production`. That is one `LOAD DATA` statement per table, seven in all.

### `tables/country_password.sql` (mounted as `5_country_password.sql`)

**I19. Create `CountryPassword`**: one password hash per country.

**I20. Add the default password rows**: gives every country the same scrypt hash, of the default password `give us 100 please`.

### `tables/rejected_trade_pair.sql` (mounted as `6_rejected_trade_pair.sql`)

**I21. Create `RejectedTradePair`**: the order and offer pairs of rejected deals.

The project's `README.md` also explains how to run `tables/country_password.sql` and `tables/rejected_trade_pair.sql` once by hand, on a database created before those files existed. That is still setup, and the same queries I19 to I21.

---

## Test-only queries

These live in `server_api/src/testing/testDatabase.js`. The test helper runs them at the start of each database test, inside a transaction that it rolls back at the end, so the data comes back. Each one empties a table, so the test starts with no orders, offers or deals.

**T1. Empty `RejectedTradePair`**, so the test starts with no rejected pairs.

**T2. Empty `TradeProposal`**, so the test starts with no deals.

**T3. Empty `TradeOfferQueue`**, so the test starts with no queue rows.

**T4. Empty `TradeOffer`**, so the test starts with no orders or offers.

**T5. Empty `TradeHistory`**, so the test starts with no trade history.
