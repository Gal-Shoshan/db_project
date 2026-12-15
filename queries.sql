// 1. expected import

SET @CountryID = 100;

SELECT
    p.ProductName,
    AVG(i.`Amount (tonnes)`) AS AverageImport,
    COALESCE(oa.OrderedAmount, 0) AS OrderedAmount,
    COALESCE(ra.ReceivedAmount, 0) AS ReceivedAmount
FROM DBWorkshop.Imports i
JOIN DBWorkshop.Products p
    ON i.ProductID = p.ProductID
LEFT JOIN (
    SELECT
        ProductId,
        SUM(Amount) AS OrderedAmount
    FROM DBWorkshop.TradeOffer
    WHERE ImporterId = @CountryID
    GROUP BY ProductId
) oa
    ON i.ProductID = oa.ProductId
LEFT JOIN (
    SELECT
        ProductID,
        SUM(Amount) AS ReceivedAmount
    FROM DBWorkshop.TradeHistory
    WHERE ImporterID = @CountryID
    GROUP BY ProductID
) ra
    ON i.ProductID = ra.ProductID
WHERE i.CountryID = @CountryID
GROUP BY
    i.ProductID,
    p.ProductName,
    oa.OrderedAmount,
    ra.ReceivedAmount
HAVING AVG(i.`Amount (tonnes)`) > 0
ORDER BY p.ProductName ASC;

-- Alternative sorting:
-- ORDER BY AverageImport DESC;
-- ORDER BY AverageImport ASC;

*****************************************************

// 2. Products with an increased import need (at least double)

SET @CountryID = 100;

WITH ImportAverages AS (
    SELECT
        CountryID,
        ProductID,
        AVG(`Amount (tonnes)`) AS AverageImport,
        MAX(Year) AS LatestYear
    FROM DBWorkshop.Imports
    WHERE CountryID = @CountryID
    GROUP BY CountryID, ProductID
),
LatestImports AS (
    SELECT
        i.CountryID,
        i.ProductID,
        i.Year,
        i.`Amount (tonnes)` AS LatestAmount
    FROM DBWorkshop.Imports i
    JOIN ImportAverages a
        ON i.CountryID = a.CountryID
        AND i.ProductID = a.ProductID
        AND i.Year = a.LatestYear
),
OrderedAmounts AS (
    SELECT
        ProductId,
        SUM(Amount) AS OrderedAmount
    FROM DBWorkshop.TradeOffer
    WHERE ImporterId = @CountryID
    GROUP BY ProductId
),
ReceivedAmounts AS (
    SELECT
        ProductID,
        SUM(Amount) AS ReceivedAmount
    FROM DBWorkshop.TradeHistory
    WHERE ImporterID = @CountryID
    GROUP BY ProductID
)
SELECT
    p.ProductName,
    a.AverageImport,
    COALESCE(oa.OrderedAmount, 0) AS OrderedAmount,
    COALESCE(ra.ReceivedAmount, 0) AS ReceivedAmount
FROM ImportAverages a
JOIN LatestImports l
    ON a.CountryID = l.CountryID
    AND a.ProductID = l.ProductID
JOIN DBWorkshop.Products p
    ON a.ProductID = p.ProductID
LEFT JOIN OrderedAmounts oa
    ON a.ProductID = oa.ProductId
LEFT JOIN ReceivedAmounts ra
    ON a.ProductID = ra.ProductID
WHERE a.AverageImport > 0
  AND l.LatestAmount >= a.AverageImport * 2
ORDER BY p.ProductName ASC;

-- Alternative sorting:
-- ORDER BY a.AverageImport DESC;
-- ORDER BY a.AverageImport ASC;

**********************************************************

// 3. Expected production / export availability

SET @CountryID = 100;

SELECT
    p.ProductName,
    AVG(pr.`Produced (tonnes)`) AS AverageProduction
FROM DBWorkshop.Production pr
JOIN DBWorkshop.Products p
    ON pr.ProductID = p.ProductID
WHERE pr.CountryID = @CountryID
GROUP BY pr.ProductID, p.ProductName
HAVING AVG(pr.`Produced (tonnes)`) > 0
ORDER BY AverageProduction DESC;

// Ascending:
ORDER BY AverageProduction ASC;
// by name
ORDER BY p.ProductName ASC;

**************************************************************

// 4. Products with increased production (at least +10%)

SET @CountryID = 100;

WITH ProductionAverages AS (
    SELECT
        CountryID,
        ProductID,
        AVG(`Produced (tonnes)`) AS AverageProduction,
        MAX(Year) AS LatestYear
    FROM DBWorkshop.Production
    WHERE CountryID = @CountryID
    GROUP BY CountryID, ProductID
),
LatestProduction AS (
    SELECT
        pr.CountryID,
        pr.ProductID,
        pr.`Produced (tonnes)` AS LatestAmount
    FROM DBWorkshop.Production pr
    JOIN ProductionAverages a
        ON pr.CountryID = a.CountryID
        AND pr.ProductID = a.ProductID
        AND pr.Year = a.LatestYear
)
SELECT
    p.ProductName,
    a.AverageProduction
FROM ProductionAverages a
JOIN LatestProduction l
    ON a.CountryID = l.CountryID
    AND a.ProductID = l.ProductID
JOIN DBWorkshop.Products p
    ON a.ProductID = p.ProductID
WHERE a.AverageProduction > 0
  AND l.LatestAmount >= a.AverageProduction * 1.1
ORDER BY a.AverageProduction DESC;

Ascending:
ORDER BY a.AverageProduction ASC;
Name:
ORDER BY p.ProductName ASC;

****************************************************

// 5. Trade offers from other countries that this country can fulfill (export)

SET @CountryID = 100;

SELECT
    p.ProductName,
    c.CountryName AS ImporterCountry,
    t.Amount AS RequestedAmount,
    AVG(pr.`Produced (tonnes)`) - COALESCE(th.ExportedAmount, 0)
        AS RemainingAmount
FROM DBWorkshop.TradeOffer t
JOIN DBWorkshop.Production pr
    ON t.ProductId = pr.ProductID
    AND pr.CountryID = @CountryID
JOIN DBWorkshop.Products p
    ON t.ProductId = p.ProductID
JOIN DBWorkshop.Countries c
    ON t.ImporterId = c.CountryID
LEFT JOIN (
    SELECT
        ProductID,
        SUM(Amount) AS ExportedAmount
    FROM DBWorkshop.TradeHistory
    WHERE ExporterID = @CountryID
    GROUP BY ProductID
) th
    ON t.ProductId = th.ProductID
WHERE t.ImporterId IS NOT NULL
GROUP BY
    t.TradeOfferID,
    p.ProductID,
    p.ProductName,
    c.CountryID,
    c.CountryName,
    t.Amount,
    th.ExportedAmount
HAVING
    AVG(pr.`Produced (tonnes)`) > 0
    AND AVG(pr.`Produced (tonnes)`) - COALESCE(th.ExportedAmount, 0) > 0;

// optional sorting:

-- Prioritize countries with lower daily calorie availability
ORDER BY (
    SELECT d.`kcal/capita`
    FROM DBWorkshop.DailyCaloriesPerCapita d
    WHERE d.CountryID = t.ImporterId
    ORDER BY d.Year DESC
    LIMIT 1
) ASC;

-- Prioritize countries with higher food waste
ORDER BY (
    SELECT f.Amount
    FROM DBWorkshop.FoodWaste f
    WHERE f.CountryID = t.ImporterId
    ORDER BY f.Year DESC
    LIMIT 1
) DESC;

****************************************************

// 6. Trade offers from other countries that this country can import

SET @CountryID = 100;

WITH ImportAverages AS (
    SELECT
        CountryID,
        ProductID,
        AVG(`Amount (tonnes)`) AS AverageImport
    FROM DBWorkshop.Imports
    WHERE CountryID = @CountryID
    GROUP BY CountryID, ProductID
)
SELECT
    p.ProductName,
    c.CountryName AS ExporterCountry,
    t.Amount
FROM DBWorkshop.TradeOffer t
JOIN ImportAverages ia
    ON t.ProductId = ia.ProductID
JOIN DBWorkshop.Products p
    ON t.ProductId = p.ProductID
LEFT JOIN DBWorkshop.Countries c
    ON t.ExporterID = c.CountryID
WHERE ia.AverageImport > 0
ORDER BY t.Amount DESC;

****************************************************
// updating planned import

INSERT INTO DBWorkshop.Imports
    (CountryID, ProductID, Year, `Amount (tonnes)`)
VALUES
    (@CountryID, @ProductID, @Year, @Amount)
ON DUPLICATE KEY UPDATE
    `Amount (tonnes)` = `Amount (tonnes)` + @Amount;

*****************************************************

// updating tradeOffer remaining amount

UPDATE DBWorkshop.TradeOffer
SET Amount = Amount - @TradedAmount
WHERE TradeOfferID = @TradeOfferID
  AND @TradedAmount > 0
  AND @TradedAmount < Amount;

// deleting closed offer

DELETE FROM DBWorkshop.TradeOffer
WHERE TradeOfferID = @TradeOfferID
  AND Amount = @TradedAmount
  AND @TradedAmount > 0;

***************************************************

// recording transaction history between two countries

SET @ImporterID = 100;
SET @ExporterID = 200;
SET @ProductID = 50;
SET @Amount = 500;

INSERT INTO DBWorkshop.TradeHistory
    (ImporterID, ExporterID, ProductID, Amount)
VALUES
    (@ImporterID, @ExporterID, @ProductID, @Amount)
ON DUPLICATE KEY UPDATE
    Amount = Amount + @Amount;

*****************************************************
*****************************************************
// QUERIES ADDED FOR server_api (server_api/src/database/dbService.js runs them with ? parameters)
*****************************************************

// 1b. expected import, as the app runs it: query 1 with cancelled orders left out of OrderedAmount,
//     and the recommended amount as the average of the product's five latest years in the data
//     (all of its years when it has fewer)

SET @CountryID = 100;

SELECT
    i.ProductID,
    p.ProductName,
    (
        SELECT AVG(y.Amount)
        FROM (
            SELECT Year, SUM(`Amount (tonnes)`) AS Amount
            FROM DBWorkshop.Imports
            WHERE CountryID = i.CountryID AND ProductID = i.ProductID
            GROUP BY Year
            ORDER BY Year DESC
            LIMIT 5
        ) y
    ) AS RecentAverageImport,
    COALESCE(oa.OrderedAmount, 0) AS OrderedAmount,
    COALESCE(ra.ReceivedAmount, 0) AS ReceivedAmount
FROM DBWorkshop.Imports i
JOIN DBWorkshop.Products p
    ON i.ProductID = p.ProductID
LEFT JOIN (
    SELECT t.ProductId, SUM(t.Amount) AS OrderedAmount
    FROM DBWorkshop.TradeOffer t
    JOIN DBWorkshop.TradeOfferQueue q ON q.TradeOfferID = t.TradeOfferID
    WHERE t.ImporterId = @CountryID AND q.CancelledAt IS NULL
    GROUP BY t.ProductId
) oa
    ON i.ProductID = oa.ProductId
LEFT JOIN (
    SELECT ProductID, SUM(Amount) AS ReceivedAmount
    FROM DBWorkshop.TradeHistory
    WHERE ImporterID = @CountryID
    GROUP BY ProductID
) ra
    ON i.ProductID = ra.ProductID
WHERE i.CountryID = @CountryID
GROUP BY i.CountryID, i.ProductID, p.ProductName, oa.OrderedAmount, ra.ReceivedAmount
HAVING AVG(i.`Amount (tonnes)`) > 0
ORDER BY p.ProductName ASC;

// 3b. export availability, as the app runs it: the available amount is the production of the
//     product's latest year in the data, and the recommended amount the average of its five latest
//     years (all of its years when it has fewer), never more than the available amount; the same
//     Production rows as the yearly exports

SET @CountryID = 100;

SELECT
    x.ProductID,
    x.ProductName,
    x.LatestProduction,
    LEAST(x.RecentAverageProduction, x.LatestProduction) AS RecommendedProduction
FROM (
    SELECT
        pr.ProductID,
        p.ProductName,
        (
            SELECT SUM(`Produced (tonnes)`)
            FROM DBWorkshop.Production
            WHERE CountryID = pr.CountryID AND ProductID = pr.ProductID
            GROUP BY Year
            ORDER BY Year DESC
            LIMIT 1
        ) AS LatestProduction,
        (
            SELECT AVG(y.Amount)
            FROM (
                SELECT Year, SUM(`Produced (tonnes)`) AS Amount
                FROM DBWorkshop.Production
                WHERE CountryID = pr.CountryID AND ProductID = pr.ProductID
                GROUP BY Year
                ORDER BY Year DESC
                LIMIT 5
            ) y
        ) AS RecentAverageProduction
    FROM DBWorkshop.Production pr
    JOIN DBWorkshop.Products p
        ON pr.ProductID = p.ProductID
    WHERE pr.CountryID = @CountryID
    GROUP BY pr.CountryID, pr.ProductID, p.ProductName
    HAVING AVG(pr.`Produced (tonnes)`) > 0
) x
ORDER BY x.LatestProduction DESC;

*****************************************************

// countries for the sign-in list

SELECT CountryID, CountryName FROM DBWorkshop.Countries ORDER BY CountryName ASC;

// sign in: the country's password hash, which the server checks with scrypt (never plain text);
// the CountryPassword table and its rows are in tables/country_password.sql

SELECT c.CountryID, c.CountryName, cp.PasswordHash
FROM DBWorkshop.Countries c
JOIN DBWorkshop.CountryPassword cp ON cp.CountryID = c.CountryID
WHERE c.CountryID = @CountryID;

// set password: after the server checks the current password against @CheckedHash (read with the
// query above), it stores the new password's scrypt hash, with a new random salt. Only this
// country's row changes, and only if it still holds the hash that was checked.

UPDATE DBWorkshop.CountryPassword
SET PasswordHash = @NewHash
WHERE CountryID = @CountryID AND PasswordHash = @CheckedHash;

// products, for the names in deal proposals

SELECT ProductID, ProductName FROM DBWorkshop.Products ORDER BY ProductName ASC;

*****************************************************

// yearly import and production history (trend filters)

SELECT ProductID, Year, `Amount (tonnes)` AS Amount
FROM DBWorkshop.Imports WHERE CountryID = @CountryID ORDER BY ProductID, Year;

SELECT ProductID, Year, `Produced (tonnes)` AS Amount
FROM DBWorkshop.Production WHERE CountryID = @CountryID ORDER BY ProductID, Year;

*****************************************************

// export screen: amount offered (open offers) and amount shipped (trade history) per product

SELECT t.ProductId, SUM(t.Amount) AS OfferedAmount
FROM DBWorkshop.TradeOffer t
JOIN DBWorkshop.TradeOfferQueue q ON q.TradeOfferID = t.TradeOfferID
WHERE t.ExporterID = @CountryID AND q.CancelledAt IS NULL
GROUP BY t.ProductId;

SELECT ProductID, SUM(Amount) AS ShippedAmount
FROM DBWorkshop.TradeHistory WHERE ExporterID = @CountryID GROUP BY ProductID;

*****************************************************

// matcher: orders and offers (TradeOffer + TradeOfferQueue)
// TradeOfferID has no AUTO_INCREMENT, so the next id is read inside the transaction

SELECT COALESCE(MAX(TradeOfferID), 0) + 1 AS NextID FROM DBWorkshop.TradeOffer;

SELECT COALESCE(MAX(QueuePosition), 0) + 1 AS NextPosition FROM DBWorkshop.TradeOfferQueue;

// an order sets ImporterId, an offer sets ExporterID
INSERT INTO DBWorkshop.TradeOffer (TradeOfferID, ImporterId, ExporterID, ProductId, Amount)
VALUES (@TradeOfferID, @ImporterID, @ExporterID, @ProductID, @Amount);

INSERT INTO DBWorkshop.TradeOfferQueue (TradeOfferID, QueuePosition, CreatedAt, CancelledAt)
VALUES (@TradeOfferID, @QueuePosition, @Now, NULL);

SELECT t.TradeOfferID, t.ImporterId, t.ExporterID, t.ProductId, t.Amount,
       q.QueuePosition, q.CreatedAt, q.CancelledAt
FROM DBWorkshop.TradeOffer t JOIN DBWorkshop.TradeOfferQueue q ON q.TradeOfferID = t.TradeOfferID
WHERE t.TradeOfferID = @TradeOfferID;

// orders (offers: the same with ExporterID)
SELECT t.TradeOfferID, t.ImporterId, t.ExporterID, t.ProductId, t.Amount,
       q.QueuePosition, q.CreatedAt, q.CancelledAt
FROM DBWorkshop.TradeOffer t JOIN DBWorkshop.TradeOfferQueue q ON q.TradeOfferID = t.TradeOfferID
WHERE t.ImporterId IS NOT NULL
  AND (@CountryID IS NULL OR t.ImporterId = @CountryID)
  AND (@ProductID IS NULL OR t.ProductId = @ProductID)
ORDER BY t.TradeOfferID ASC;

UPDATE DBWorkshop.TradeOfferQueue SET CancelledAt = @Now WHERE TradeOfferID = @TradeOfferID;

UPDATE DBWorkshop.TradeOfferQueue SET QueuePosition = @QueuePosition WHERE TradeOfferID = @TradeOfferID;

// setting a total (PUT /orders/total, PUT /offers/total): the lowest total is what the country
// already received (orders) or sent (offers) in approved deals
SELECT COALESCE(SUM(Amount), 0) AS Amount
FROM DBWorkshop.TradeHistory WHERE ImporterID = @CountryID AND ProductID = @ProductID;

SELECT COALESCE(SUM(Amount), 0) AS Amount
FROM DBWorkshop.TradeHistory WHERE ExporterID = @CountryID AND ProductID = @ProductID;

// lowering takes the amount off open orders or offers, newest first; one lowered to 0 is cancelled
// with the CancelledAt update above
UPDATE DBWorkshop.TradeOffer SET Amount = @Amount WHERE TradeOfferID = @TradeOfferID;

*****************************************************

// matcher: deals (TradeProposal); rows are never deleted, except a deal that one side rejects and
// a proposed deal that lowering a total cancels (see the end of this section)

INSERT INTO DBWorkshop.TradeProposal
    (ProposalID, ProductID, OrderID, OfferID, ImporterID, ExporterID, Amount, Status,
     ImporterApproved, ExporterApproved, RejectedBy, CreatedAt, ExpiresAt, ResolvedAt)
VALUES (@ProposalID, @ProductID, @OrderID, @OfferID, @ImporterID, @ExporterID, @Amount, 'proposed',
        FALSE, FALSE, NULL, @Now, @ExpiresAt, NULL);

SELECT * FROM DBWorkshop.TradeProposal WHERE ProposalID = @ProposalID;

// list; GET /deals passes the current year, so the app shows only this year's deals
SELECT * FROM DBWorkshop.TradeProposal
WHERE (@CountryID IS NULL OR ImporterID = @CountryID OR ExporterID = @CountryID)
  AND (@ProductID IS NULL OR ProductID = @ProductID)
  AND (@Status IS NULL OR Status = @Status)
  AND (@Year IS NULL OR YEAR(CreatedAt) = @Year)
ORDER BY ProposalNumber ASC;

SELECT * FROM DBWorkshop.TradeProposal
WHERE OrderID = @TradeOfferID OR OfferID = @TradeOfferID
ORDER BY ProposalNumber ASC;

SELECT * FROM DBWorkshop.TradeProposal
WHERE Status = 'proposed' AND ExpiresAt <= @Now
ORDER BY ProposalNumber ASC;

// on approval, in the same transaction as "recording transaction history between two countries"
UPDATE DBWorkshop.TradeProposal
SET Status = @Status, ImporterApproved = @ImporterApproved, ExporterApproved = @ExporterApproved,
    RejectedBy = @RejectedBy, ResolvedAt = @Now
WHERE ProposalID = @ProposalID;

// rejecting a deal (either side, until both approved): store the order and offer as a rejected
// pair, then delete the deal; lowering a total deletes the proposed deals it cancels the same way,
// without storing a pair. The RejectedTradePair table is in tables/rejected_trade_pair.sql.
INSERT IGNORE INTO DBWorkshop.RejectedTradePair (OrderID, OfferID) VALUES (@OrderID, @OfferID);

DELETE FROM DBWorkshop.TradeProposal WHERE ProposalID = @ProposalID AND Status = 'proposed';

// the product's rejected pairs, which the matcher never proposes again
SELECT r.OrderID, r.OfferID
FROM DBWorkshop.RejectedTradePair r
JOIN DBWorkshop.TradeOffer t ON t.TradeOfferID = r.OrderID
WHERE t.ProductId = @ProductID;
