-- ===== Sign in and passwords =====

-- name: findCountryPassword
-- Reads one country's name and stored password hash.
SELECT
    c.CountryID,
    c.CountryName,
    cp.PasswordHash
FROM Countries c
JOIN CountryPassword cp
    ON cp.CountryID = c.CountryID
WHERE c.CountryID = ?;

-- name: updatePasswordHash
-- Stores a country's new password hash, only if the hash that was checked is still stored.
UPDATE CountryPassword
SET PasswordHash = ?
WHERE CountryID = ?
    AND PasswordHash = ?;

-- ===== Countries and products =====

-- name: listCountries
-- Lists every country's id and name, by name.
SELECT
    CountryID,
    CountryName
FROM Countries
ORDER BY CountryName ASC;

-- name: listProducts
-- Lists every product's id and name, by name.
SELECT
    ProductID,
    ProductName
FROM Products
ORDER BY ProductName ASC;

-- ===== Import amounts =====

-- name: listExpectedImports
-- Lists the products the country imports, with the average of their 5 latest years and the amounts ordered and received.
SELECT
    i.ProductID,
    p.ProductName,
    (
        SELECT AVG(y.Amount)
        FROM (
            SELECT
                Year,
                SUM(`Amount (tonnes)`) AS Amount
            FROM Imports
            WHERE CountryID = i.CountryID
                AND ProductID = i.ProductID
            GROUP BY Year
            ORDER BY Year DESC
            LIMIT 5
        ) y
    ) AS RecentAverageImport,
    COALESCE(oa.OrderedAmount, 0) AS OrderedAmount,
    COALESCE(ra.ReceivedAmount, 0) AS ReceivedAmount
FROM Imports i
JOIN Products p
    ON i.ProductID = p.ProductID
LEFT JOIN (
    SELECT
        t.ProductId,
        SUM(t.Amount) AS OrderedAmount
    FROM TradeOffer t
    JOIN TradeOfferQueue q
        ON q.TradeOfferID = t.TradeOfferID
    WHERE t.ImporterId = ?
        AND q.CancelledAt IS NULL
    GROUP BY t.ProductId
) oa
    ON i.ProductID = oa.ProductId
LEFT JOIN (
    SELECT
        ProductID,
        SUM(Amount) AS ReceivedAmount
    FROM TradeHistory
    WHERE ImporterID = ?
    GROUP BY ProductID
) ra
    ON i.ProductID = ra.ProductID
WHERE i.CountryID = ?
GROUP BY
    i.CountryID,
    i.ProductID,
    p.ProductName,
    oa.OrderedAmount,
    ra.ReceivedAmount
HAVING AVG(i.`Amount (tonnes)`) > 0
ORDER BY p.ProductName ASC;

-- name: listYearlyImports
-- Lists the country's import of each product in each year.
SELECT
    ProductID,
    Year,
    `Amount (tonnes)` AS Amount
FROM Imports
WHERE CountryID = ?
ORDER BY
    ProductID,
    Year;

-- ===== Export amounts =====

-- name: listExportAvailability
-- Lists the products the country produces, with their latest year's production and the average of their 5 latest years, capped at that amount.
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
            FROM Production
            WHERE CountryID = pr.CountryID
                AND ProductID = pr.ProductID
            GROUP BY Year
            ORDER BY Year DESC
            LIMIT 1
        ) AS LatestProduction,
        (
            SELECT AVG(y.Amount)
            FROM (
                SELECT
                    Year,
                    SUM(`Produced (tonnes)`) AS Amount
                FROM Production
                WHERE CountryID = pr.CountryID
                    AND ProductID = pr.ProductID
                GROUP BY Year
                ORDER BY Year DESC
                LIMIT 5
            ) y
        ) AS RecentAverageProduction
    FROM Production pr
    JOIN Products p
        ON pr.ProductID = p.ProductID
    WHERE pr.CountryID = ?
    GROUP BY
        pr.CountryID,
        pr.ProductID,
        p.ProductName
    HAVING AVG(pr.`Produced (tonnes)`) > 0
) x
ORDER BY x.LatestProduction DESC;

-- name: listYearlyProduction
-- Lists the country's production of each product in each year.
SELECT
    ProductID,
    Year,
    `Produced (tonnes)` AS Amount
FROM Production
WHERE CountryID = ?
ORDER BY
    ProductID,
    Year;

-- name: listOfferedAmounts
-- Sums the country's export offers that are not cancelled, per product.
SELECT
    t.ProductId,
    SUM(t.Amount) AS OfferedAmount
FROM TradeOffer t
JOIN TradeOfferQueue q
    ON q.TradeOfferID = t.TradeOfferID
WHERE t.ExporterID = ?
    AND q.CancelledAt IS NULL
GROUP BY t.ProductId;

-- name: listShippedAmounts
-- Sums what the country has exported in approved deals, per product.
SELECT
    ProductID,
    SUM(Amount) AS ShippedAmount
FROM TradeHistory
WHERE ExporterID = ?
GROUP BY ProductID;

-- ===== Orders and offers =====

-- name: nextTradeOfferId
-- Gives the next free order or offer id, because TradeOffer has no auto-increment.
SELECT COALESCE(MAX(TradeOfferID), 0) + 1 AS NextID
FROM TradeOffer;

-- name: nextQueuePosition
-- Gives the next place at the end of the queue of orders and offers.
SELECT COALESCE(MAX(QueuePosition), 0) + 1 AS NextPosition
FROM TradeOfferQueue;

-- name: insertTradeOffer
-- Stores a new order (with the importer set) or offer (with the exporter set).
INSERT INTO TradeOffer (
    TradeOfferID,
    ImporterId,
    ExporterID,
    ProductId,
    Amount
)
VALUES (?, ?, ?, ?, ?);

-- name: insertTradeOfferQueue
-- Stores a new order's or offer's place in the queue and when it was placed.
INSERT INTO TradeOfferQueue (
    TradeOfferID,
    QueuePosition,
    CreatedAt,
    CancelledAt
)
VALUES (?, ?, ?, NULL);

-- name: findListing
-- Reads one order or offer with its queue data.
SELECT
    t.TradeOfferID,
    t.ImporterId,
    t.ExporterID,
    t.ProductId,
    t.Amount,
    q.QueuePosition,
    q.CreatedAt,
    q.CancelledAt
FROM TradeOffer t
JOIN TradeOfferQueue q
    ON q.TradeOfferID = t.TradeOfferID
WHERE t.TradeOfferID = ?;

-- name: listOrders
-- Lists the orders oldest first, of one country and one product, where a NULL country or product matches all.
SELECT
    t.TradeOfferID,
    t.ImporterId,
    t.ExporterID,
    t.ProductId,
    t.Amount,
    q.QueuePosition,
    q.CreatedAt,
    q.CancelledAt
FROM TradeOffer t
JOIN TradeOfferQueue q
    ON q.TradeOfferID = t.TradeOfferID
WHERE t.ImporterId IS NOT NULL
    AND (? IS NULL OR t.ImporterId = ?)
    AND (? IS NULL OR t.ProductId = ?)
ORDER BY t.TradeOfferID ASC;

-- name: listOffers
-- Lists the offers oldest first, of one country and one product, where a NULL country or product matches all.
SELECT
    t.TradeOfferID,
    t.ImporterId,
    t.ExporterID,
    t.ProductId,
    t.Amount,
    q.QueuePosition,
    q.CreatedAt,
    q.CancelledAt
FROM TradeOffer t
JOIN TradeOfferQueue q
    ON q.TradeOfferID = t.TradeOfferID
WHERE t.ExporterID IS NOT NULL
    AND (? IS NULL OR t.ExporterID = ?)
    AND (? IS NULL OR t.ProductId = ?)
ORDER BY t.TradeOfferID ASC;

-- name: sumImportedAmount
-- Sums what the country has received of one product in approved deals.
SELECT COALESCE(SUM(Amount), 0) AS Amount
FROM TradeHistory
WHERE ImporterID = ?
    AND ProductID = ?;

-- name: sumExportedAmount
-- Sums what the country has sent of one product in approved deals.
SELECT COALESCE(SUM(Amount), 0) AS Amount
FROM TradeHistory
WHERE ExporterID = ?
    AND ProductID = ?;

-- name: updateListingAmount
-- Sets a new amount on one order or offer.
UPDATE TradeOffer
SET Amount = ?
WHERE TradeOfferID = ?;

-- name: cancelListing
-- Marks one order or offer as cancelled, with the time.
UPDATE TradeOfferQueue
SET CancelledAt = ?
WHERE TradeOfferID = ?;

-- name: requeueListing
-- Moves one order or offer to a new place in the queue.
UPDATE TradeOfferQueue
SET QueuePosition = ?
WHERE TradeOfferID = ?;

-- ===== Deals =====

-- name: insertProposal
-- Stores a new deal between one order and one offer.
INSERT INTO TradeProposal (
    ProposalID,
    ProductID,
    OrderID,
    OfferID,
    ImporterID,
    ExporterID,
    Amount,
    Status,
    ImporterApproved,
    ExporterApproved,
    RejectedBy,
    CreatedAt,
    ExpiresAt,
    ResolvedAt
)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: findProposal
-- Reads one deal.
SELECT
    ProposalID,
    ProductID,
    OrderID,
    OfferID,
    ImporterID,
    ExporterID,
    Amount,
    Status,
    ImporterApproved,
    ExporterApproved,
    RejectedBy,
    CreatedAt,
    ExpiresAt,
    ResolvedAt
FROM TradeProposal
WHERE ProposalID = ?;

-- name: listProposals
-- Lists the deals oldest first, of one country, product, status and year, where a NULL value matches all.
SELECT
    ProposalID,
    ProductID,
    OrderID,
    OfferID,
    ImporterID,
    ExporterID,
    Amount,
    Status,
    ImporterApproved,
    ExporterApproved,
    RejectedBy,
    CreatedAt,
    ExpiresAt,
    ResolvedAt
FROM TradeProposal
WHERE (? IS NULL OR ImporterID = ? OR ExporterID = ?)
    AND (? IS NULL OR ProductID = ?)
    AND (? IS NULL OR Status = ?)
    AND (? IS NULL OR YEAR(CreatedAt) = ?)
ORDER BY ProposalNumber ASC;

-- name: listProposalsOfListing
-- Lists the deals of one order or offer, oldest first.
SELECT
    ProposalID,
    ProductID,
    OrderID,
    OfferID,
    ImporterID,
    ExporterID,
    Amount,
    Status,
    ImporterApproved,
    ExporterApproved,
    RejectedBy,
    CreatedAt,
    ExpiresAt,
    ResolvedAt
FROM TradeProposal
WHERE OrderID = ?
    OR OfferID = ?
ORDER BY ProposalNumber ASC;

-- name: listOverdueProposals
-- Lists the proposed deals whose approval time has passed, oldest first.
SELECT
    ProposalID,
    ProductID,
    OrderID,
    OfferID,
    ImporterID,
    ExporterID,
    Amount,
    Status,
    ImporterApproved,
    ExporterApproved,
    RejectedBy,
    CreatedAt,
    ExpiresAt,
    ResolvedAt
FROM TradeProposal
WHERE Status = 'proposed'
    AND ExpiresAt <= ?
ORDER BY ProposalNumber ASC;

-- name: updateProposal
-- Saves a deal's status, both sides' approvals, who rejected it and when it was settled.
UPDATE TradeProposal
SET
    Status = ?,
    ImporterApproved = ?,
    ExporterApproved = ?,
    RejectedBy = ?,
    ResolvedAt = ?
WHERE ProposalID = ?;

-- name: recordTrade
-- Adds an approved deal's amount to the trade history of its importer, exporter and product.
INSERT INTO TradeHistory (
    ImporterID,
    ExporterID,
    ProductID,
    Amount
)
VALUES (?, ?, ?, ?)
ON DUPLICATE KEY UPDATE Amount = Amount + ?;

-- name: insertRejectedPair
-- Stores a rejected deal's order and offer, so the matcher never pairs them again.
INSERT IGNORE INTO RejectedTradePair (
    OrderID,
    OfferID
)
VALUES (?, ?);

-- name: deleteProposal
-- Deletes one deal, but only while it is still proposed.
DELETE FROM TradeProposal
WHERE ProposalID = ?
    AND Status = 'proposed';

-- name: listRejectedPairs
-- Lists the rejected order and offer pairs of one product.
SELECT
    r.OrderID,
    r.OfferID
FROM RejectedTradePair r
JOIN TradeOffer t
    ON t.TradeOfferID = r.OrderID
WHERE t.ProductId = ?;

-- ===== Connection and transactions =====

-- name: checkConnection
-- Checks that the database answers, when the server starts.
SELECT 1;

-- name: createSavepoint
-- Marks a point in the open transaction that a nested transaction can roll back to.
SAVEPOINT nested_work;

-- name: releaseSavepoint
-- Keeps the nested transaction's work and removes its savepoint.
RELEASE SAVEPOINT nested_work;

-- name: rollbackToSavepoint
-- Undoes the nested transaction's work back to its savepoint.
ROLLBACK TO SAVEPOINT nested_work;
