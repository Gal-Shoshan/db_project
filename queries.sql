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
    AND i.Year < YEAR(CURDATE())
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
    AND i.Year < YEAR(CURDATE())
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