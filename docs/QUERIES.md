# SQL queries

What each SQL query in the project does, and what runs it. This describes the code as it is now.

| | Count |
| --- | --- |
| **Queries in total** | **69** |
| Used by the application at runtime | 33 |
| Used for initialization | 22 |
| Not used | 14 |

What counts as one query: one complete SQL statement in [`../queries.sql`](../queries.sql), in `server_api/src/database/dbService.js`, in a database setup script, or in the test helper `server_api/src/testing/testDatabase.js`. These are not counted:

- the `SET @CountryID = 100;` lines in `queries.sql`, which only fill in sample values for running a query by hand;
- the "Alternative sorting" `ORDER BY` lines in `queries.sql`, which are pieces of query 1, 2, 3, 4 and 5 and not queries of their own;
- the transaction commands the DB service sends around its queries (begin, commit, rollback and savepoints).

`queries.sql` names its first queries by number (1 to 6) and the rest by the comment above them. Below, each query is named the way `queries.sql` names it, with its line number. In `queries.sql` the queries use `@` variables and the `DBWorkshop.` prefix. In the DB service they use `?` parameters and no prefix. That is the only difference unless an entry says otherwise.

## Used by the application at runtime

The server runs all of these through `server_api/src/database/dbService.js`, with one function per query. The pages below are the web app's pages. Some endpoints exist only in the server's API and no page calls them. Those are marked "API only".

### Sign-in, session and password

**R1. `checkConnection`**. Not in `queries.sql`.
- Does: runs `SELECT 1` to check that the database answers.
- Used: runs once when the server starts (`server_api/src/index.js`). If it fails, the server doesn't start. Note: no page or endpoint calls it. It is here because it runs every time the app starts, while the initialization queries run only when the database is created.

**R2. `listCountries`**. "countries for the sign-in list", line 410.
- Does: lists every country's id and name, by name.
- Used: `GET /countries`, the only endpoint that works without signing in. The sign-in page fills its country list from it, and the deal proposals pages use it to show partner names.

**R3. `findCountryPassword`**. "sign in", line 415.
- Does: reads one country's name and stored password hash.
- Used: `POST /sign-in` checks the typed password against the hash (sign-in page). `GET /session` and `POST /session/cookie` use it to find the signed-in country. They run when a page loads with a session cookie, and when the user accepts cookies in the cookie notice. `PUT /countries/:countryId/password` reads it to check the current password first.

**R4. `updatePasswordHash`**. "set password", line 424.
- Does: stores a new password hash for one country. It changes nothing if the stored hash has changed since it was checked.
- Used: `PUT /countries/:countryId/password`, from the set-password form in the Profile window of the personal area's top bar.

### Buy: Expected import page

**R5. `listExpectedImports`**. "1b. expected import, as the app runs it", line 323.
- Does: for each product the country imports, gives the average import of its five latest years, the amount ordered (cancelled orders left out) and the amount received.
- Used: `GET /countries/:countryId/expected-imports`, which loads the table on the Expected import page.

**R6. `listYearlyImports`**. "yearly import and production history (trend filters)", first query, line 436.
- Does: lists the country's imported amount of each product in each year.
- Used: the same `GET /countries/:countryId/expected-imports` call adds this yearly history to each row. The Expected import page uses it for its trend filters.

### Sell: Export availability page

**R7. `listExportAvailability`**. "3b. export availability, as the app runs it", line 369.
- Does: for each product the country produces, gives its latest year's production (the amount available) and the average of its five latest years, never more than that amount (the recommended amount).
- Used: `GET /countries/:countryId/export-availability`, which loads the table on the Export availability page.

**R8. `listYearlyProduction`**. "yearly import and production history (trend filters)", second query, line 439.
- Does: lists the country's production of each product in each year.
- Used: the same export-availability call adds this yearly history to each row, for the page's trend filters.

**R9. `listOfferedAmounts`**. "export screen: amount offered", first query, line 446.
- Does: sums the country's open (not cancelled) export offers per product.
- Used: the same export-availability call. It is the "offered" amount on the Export availability page.

**R10. `listShippedAmounts`**. "export screen: amount shipped", second query, line 452.
- Does: sums what the country has exported per product, from the trade history.
- Used: the same export-availability call. The page shows it as the amount ordered from the country.

### Orders and offers (the matcher)

The order dialog on the Expected import page calls `PUT /orders/total`. The offer dialog on the Export availability page calls `PUT /offers/total`. Each sets the country's total for one product. Raising the total places a new order or offer for the difference. Lowering it takes the amount off the newest ones. After every change, the matcher proposes the new deals that are now possible.

**R11. `nextTradeOfferId`**. "matcher: orders and offers", line 460.
- Does: works out the next free order or offer id, because `TradeOffer` has no auto-increment.
- Used: when an order or offer is placed: raising a total with `PUT /orders/total` or `PUT /offers/total`, or `POST /orders` and `POST /offers` (API only).

**R12. `nextQueuePosition`**. Same section, line 462.
- Does: works out the next place at the end of the queue.
- Used: when an order or offer is placed (as in R11). Also when a deal expires and a side that didn't answer moves to the end of the queue (see R30).

**R13. `insertTradeOffer`**. Same section, line 465.
- Does: stores a new order (importer set) or offer (exporter set) with its product and amount.
- Used: when an order or offer is placed (as in R11).

**R14. `insertTradeOfferQueue`**. Same section, line 468.
- Does: stores the new order's or offer's queue place and creation time.
- Used: right after R13, in the same transaction.

**R15. `findListing`**. Same section, line 471.
- Does: reads one order or offer with its queue data.
- Used: `GET /orders/:id`, `GET /offers/:id`, `DELETE /orders/:id` and `DELETE /offers/:id` (all API only).

**R16. `listOrders`**. "orders", line 477.
- Does: lists orders, optionally only one country's or one product's, oldest first.
- Used: `GET /orders` (API only). `PUT /orders/total` uses it to find the country's current orders. The matcher uses it to find the waiting orders of a product, each time it looks for new deals.

**R17. `listOffers`**. Only described in `queries.sql`, as "(offers: the same with ExporterID)", line 476.
- Does: the same as R16, for offers.
- Used: `GET /offers` (API only), `PUT /offers/total`, and the matcher's search for new deals.

**R18. `cancelListing`**. The `CancelledAt` update, line 485.
- Does: marks an order or offer as cancelled, with the time.
- Used: `DELETE /orders/:id` and `DELETE /offers/:id` (API only). Also when lowering a total takes an order or offer down to 0 (the order and offer dialogs).

**R19. `updateListingAmount`**. "lowering takes the amount off open orders or offers", line 499.
- Does: sets a new amount on one order or offer.
- Used: when lowering a total leaves an order or offer above 0 (`PUT /orders/total`, `PUT /offers/total`).

**R20. `sumImportedAmount`**. "setting a total", first query, line 491.
- Does: sums what the country already received of one product in approved deals.
- Used: `PUT /orders/total`. The order dialog can't lower the total below this amount.

**R21. `sumExportedAmount`**. "setting a total", second query, line 494.
- Does: sums what the country already sent of one product in approved deals.
- Used: `PUT /offers/total`. The offer dialog can't lower the total below this amount.

### Deals: Deal proposals pages (Buy and Sell)

**R22. `insertProposal`**. "matcher: deals", line 506.
- Does: stores a new proposed deal between one order and one offer, with the time it expires.
- Used: by the matcher, each time it finds a new pair: after an order or offer is placed, raised, lowered or cancelled, and after a deal is rejected or expires.

**R23. `findProposal`**. Same section, line 512.
- Does: reads one deal.
- Used: `POST /deals/:id/approve` and `POST /deals/:id/reject`, from the confirm and reject buttons on the Deal proposals pages. Also `GET /deals/:id` (API only).

**R24. `listProposals`**. "list", line 515.
- Does: lists deals, optionally only one country's, one product's, one status or one year's, oldest first.
- Used: `GET /deals`, with the current year, which loads the Deal proposals pages. The matcher also uses it to read all deals of a product when it looks for new deals.

**R25. `listProposalsOfListing`**. Same section, line 522.
- Does: lists the deals of one order or offer.
- Used: to work out how much of an order or offer is already in deals. This happens when orders or offers are returned (API only), when one is cancelled, and when a total is lowered from the order or offer dialog.

**R26. `updateProposal`**. "on approval", line 531.
- Does: saves a deal's status, the two sides' approvals, who rejected it and when it was settled.
- Used: `POST /deals/:id/approve` (the confirm button on the Deal proposals pages). Also cancelling an order or offer, which marks its proposed deals rejected, and expiring overdue deals.

**R27. `recordTrade`**. "recording transaction history between two countries", line 305.
- Does: adds the deal's amount to the trade history between the two countries for that product.
- Used: `POST /deals/:id/approve`, when the second side confirms on the Deal proposals page. It runs in the same transaction as R26. Its totals are what R10, R20 and R21 read.

**R28. `insertRejectedPair`**. "rejecting a deal", line 539.
- Does: stores the order and offer of a rejected deal as a pair that is never proposed again.
- Used: `POST /deals/:id/reject`, from the reject button on the Deal proposals pages.

**R29. `deleteProposal`**. Same section, line 541.
- Does: deletes a deal, but only while it is still proposed.
- Used: `POST /deals/:id/reject`, right after R28. Also when lowering a total cancels proposed deals (order and offer dialogs).

**R30. `requeueListing`**. The `QueuePosition` update, line 487.
- Does: moves an order or offer to a new queue place.
- Used: when a deal expires, its sides that didn't answer move to the end of the queue. This runs on the expiry timer (R32), or when someone confirms or rejects a deal that is already overdue.

**R31. `listRejectedPairs`**. "the product's rejected pairs", line 544.
- Does: lists the stored rejected pairs of one product.
- Used: by the matcher, so it never proposes those pairs again.

**R32. `listOverdueProposals`**. Same section, line 526.
- Does: lists the proposed deals whose approval time has passed.
- Used: a timer in the server (`server_api/src/index.js`) runs it at a set interval and expires those deals. Note: no endpoint calls it. Its result shows on the Deal proposals pages as expired deals.

**R33. `listProducts`**. "products, for the names in deal proposals", line 430.
- Does: lists every product's id and name, by name.
- Used: `GET /products`, which the Deal proposals pages load to show product names.

---

## Used for initialization

These run only when the database is created. `compose.yaml` mounts the files into MySQL's `/docker-entrypoint-initdb.d/` folder. MySQL runs them once, in the order of their mounted names (1 to 6), on the `db` container's first start with an empty `db_data` volume. They never run again unless that volume is deleted.

### `Setup_queries.txt` (mounted as `1_schema.sql`)

**I1. Create the `DBWorkshop` schema** if it doesn't exist. Compose already creates it through `MYSQL_DATABASE`, so here this changes nothing.

**I2 to I10. Create the nine data tables**: `Countries`, `Population`, `DailyCaloriesPerCapita`, `Products`, `FoodWaste`, `Imports`, `Production`, `TradeOffer` and `TradeHistory`. Each one is a separate statement.

### `tables/trade_offer_queue.sql` (mounted as `2_trade_offer_queue.sql`)

**I11. Create `TradeOfferQueue`**: each order's or offer's queue place, creation time and cancellation time.

### `tables/trade_proposal.sql` (mounted as `3_trade_proposal.sql`)

**I12. Create `TradeProposal`**: the deals.

### `server_api/migrations/load_tables.sql` (mounted as `4_load_tables.sql`)

**I13 to I19. Load the CSV files** from `tables/` into `Countries`, `Products`, `Population`, `DailyCaloriesPerCapita`, `FoodWaste`, `Imports` and `Production`. That is one `LOAD DATA` statement per table, seven in all.

### `tables/country_password.sql` (mounted as `5_country_password.sql`)

**I20. Create `CountryPassword`**: one password hash per country.

**I21. Add the default password rows**: gives every country the same scrypt hash, of the default password `give us 100 please`.

### `tables/rejected_trade_pair.sql` (mounted as `6_rejected_trade_pair.sql`)

**I22. Create `RejectedTradePair`**: the order and offer pairs of rejected deals.

The project's `README.md` also explains how to run `tables/country_password.sql` and `tables/rejected_trade_pair.sql` once by hand, on a database created before those files existed. That is still initialization, and the same queries I20 to I22.

---

## Not used

Nothing in the running app runs these.

### Early queries in `queries.sql`

**N1. Query 1, "expected import"**, line 5.
- Does: for each product the country imports, gives its average import over all years, with the amounts ordered and received.
- Why not used: query 1b (R5) replaced it. 1b leaves cancelled orders out and averages only the five latest years.

**N2. Query 2, "Products with an increased import need (at least double)"**, line 50.
- Does: lists the products whose latest import is at least twice their average import.
- Why not used: the Expected import page works out its trend filters in the browser, from the yearly history in R6.

**N3. Query 3, "Expected production / export availability"**, line 117.
- Does: gives the country's average production of each product.
- Why not used: query 3b (R7) replaced it. 3b uses the latest year as the available amount and a five-year average, no higher than that amount, as the recommended amount.

**N4. Query 4, "Products with increased production (at least +10%)"**, line 139.
- Does: lists the products whose latest production is at least 10% above their average.
- Why not used: the Export availability page works out its trend filters in the browser, from the yearly history in R8.

**N5. Query 5, "Trade offers from other countries that this country can fulfill (export)"**, line 184.
- Does: lists other countries' import orders for products this country produces, with how much it has left to export.
- Why not used: no page lists other countries' orders. The matcher pairs orders with offers by itself and proposes deals.

**N6. Query 6, "Trade offers from other countries that this country can import"**, line 246.
- Does: lists other countries' offers of products this country imports.
- Why not used: for the same reason as N5, no page lists other countries' offers.

**N7. "updating planned import"**, line 272.
- Does: adds an amount to the country's import history in `Imports`.
- Why not used: the app never writes to `Imports`. It keeps orders in `TradeOffer` and `TradeOfferQueue` (R13, R14).

**N8. "updating tradeOffer remaining amount"**, line 283.
- Does: subtracts a traded amount from an order or offer.
- Why not used: an order's or offer's amount stays as placed. The matcher tracks the matched part in `TradeProposal`. Lowering a total sets a new amount with R19.

**N9. "deleting closed offer"**, line 291.
- Does: deletes an order or offer once its whole amount is traded.
- Why not used: orders and offers are never deleted, so their deals and rejected pairs keep pointing at them. They are cancelled instead (R18).

### Test-only queries in `server_api/src/testing/testDatabase.js`

Note: these are used only by the server's database tests. The tests run them inside a transaction and roll it back at the end, so the data comes back.

**N10. Empty `RejectedTradePair`**. Why not used: test only. It runs before a test so it starts with no rejected pairs.

**N11. Empty `TradeProposal`**. Why not used: test only. It runs before a test so it starts with no deals.

**N12. Empty `TradeOfferQueue`**. Why not used: test only. It runs before a test so it starts with no queue rows.

**N13. Empty `TradeOffer`**. Why not used: test only. It runs before a test so it starts with no orders or offers.

**N14. Empty `TradeHistory`**. Why not used: test only. It runs before a test so it starts with no trade history.
