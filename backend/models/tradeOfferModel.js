
async function createImportRequest(
    connection,
    countryID,
    productID,
    amount
) {
    const [result] = await connection.execute(`
        INSERT INTO DBWorkshop.TradeOffer
            (ImporterID, ExporterID, ProductID, Amount)
        VALUES (?, NULL, ?, ?)
    `, [countryID, productID, amount]);

    return result.insertId;
}


async function createExportOffer(
    connection,
    countryID,
    productID,
    amount
) {
    const [result] = await connection.execute(`
        INSERT INTO DBWorkshop.TradeOffer
            (ImporterID, ExporterID, ProductID, Amount)
        VALUES (NULL, ?, ?, ?)
    `, [countryID, productID, amount]);

    return result.insertId;
}


async function getOfferForUpdate(connection, offerID) {
    const [rows] = await connection.execute(`
        SELECT *
        FROM DBWorkshop.TradeOffer
        WHERE TradeOfferID = ?
        FOR UPDATE
    `, [offerID]);

    return rows[0] || null;
}


async function reduceOffer(connection, offerID, amount) {
    const [result] = await connection.execute(`
        UPDATE DBWorkshop.TradeOffer
        SET Amount = Amount - ?
        WHERE TradeOfferID = ?
          AND Amount >= ?
    `, [amount, offerID, amount]);

    return result.affectedRows;
}


async function deleteOffer(connection, offerID) {
    await connection.execute(`
        DELETE FROM DBWorkshop.TradeOffer
        WHERE TradeOfferID = ?
          AND Amount = 0
    `, [offerID]);
}



async function getOffersForCountry(
    connection,
    countryID,
    direction,
    sort = 'amount_desc',
    previousDealsOnly = false
) {
    const orderBy = {
        amount_desc: 't.Amount DESC',
        amount_asc: 't.Amount ASC',
        country: 'c.CountryName ASC',
        product: 'p.ProductName ASC'
    };

    const ordering = orderBy[sort] || orderBy.amount_desc;

    if (!['import', 'export'].includes(direction)) {
        throw new Error('Invalid trade direction');
    }

    const isImport = direction === 'import';

    const partnerColumn = isImport
        ? 't.ExporterID'
        : 't.ImporterID';

    const capacityCTEs = isImport
        ? `
            ImportAverages AS (
                SELECT
                    ProductID,
                    AVG(\`Amount (tonnes)\`) AS AverageImport
                FROM DBWorkshop.Imports
                WHERE CountryID = ?
                  AND Year < YEAR(CURDATE())
                GROUP BY ProductID
            ),
            CompletedImports AS (
                SELECT
                    ProductID,
                    SUM(\`Amount (tonnes)\`) AS CompletedAmount
                FROM DBWorkshop.Imports
                WHERE CountryID = ?
                  AND Year = YEAR(CURDATE())
                GROUP BY ProductID
            ),
            OrderedImports AS (
                SELECT
                    ProductID,
                    SUM(Amount) AS OrderedAmount
                FROM DBWorkshop.TradeOffer
                WHERE ImporterID = ?
                GROUP BY ProductID
            ),
            Capacity AS (
                SELECT
                    a.ProductID,
                    a.AverageImport
                        - COALESCE(c.CompletedAmount, 0)
                        - COALESCE(o.OrderedAmount, 0)
                        AS RemainingCapacity
                FROM ImportAverages a
                LEFT JOIN CompletedImports c
                    ON c.ProductID = a.ProductID
                LEFT JOIN OrderedImports o
                    ON o.ProductID = a.ProductID
            )
        `
        : `
            ProductionAverages AS (
                SELECT
                    ProductID,
                    AVG(\`Produced (tonnes)\`) AS AverageProduction
                FROM DBWorkshop.Production
                WHERE CountryID = ?
                  AND Year < YEAR(CURDATE())
                GROUP BY ProductID
            ),
            CompletedExports AS (
                SELECT
                    ProductID,
                    SUM(Amount) AS ExportedAmount
                FROM DBWorkshop.TradeHistory
                WHERE ExporterID = ?
                GROUP BY ProductID
            ),
            OpenOffers AS (
                SELECT
                    ProductID,
                    SUM(Amount) AS OfferedAmount
                FROM DBWorkshop.TradeOffer
                WHERE ExporterID = ?
                GROUP BY ProductID
            ),
            Capacity AS (
                SELECT
                    a.ProductID,
                    a.AverageProduction
                        - COALESCE(e.ExportedAmount, 0)
                        - COALESCE(o.OfferedAmount, 0)
                        AS RemainingCapacity
                FROM ProductionAverages a
                LEFT JOIN CompletedExports e
                    ON e.ProductID = a.ProductID
                LEFT JOIN OpenOffers o
                    ON o.ProductID = a.ProductID
            )
        `;

    const capacityParams = isImport
        ? [countryID, countryID, countryID]
        : [countryID, countryID, countryID];

    const previousDealsFilter = previousDealsOnly
        ? `
            AND EXISTS (
                SELECT 1
                FROM DBWorkshop.TradeHistory h
                WHERE
                    (
                        h.ImporterID = ?
                        AND h.ExporterID = ${partnerColumn}
                    )
                    OR
                    (
                        h.ExporterID = ?
                        AND h.ImporterID = ${partnerColumn}
                    )
            )
        `
        : '';

    const params = [
        ...capacityParams,
        countryID,
        ...(previousDealsOnly ? [countryID, countryID] : [])
    ];

    const [rows] = await connection.execute(`
        WITH
        ${capacityCTEs}

        SELECT
            t.TradeOfferID,
            t.ProductID,
            p.ProductName,
            t.ImporterID,
            t.ExporterID,
            ${partnerColumn} AS PartnerID,
            c.CountryName AS PartnerCountry,
            t.Amount,
            cap.RemainingCapacity

        FROM DBWorkshop.TradeOffer t

        JOIN DBWorkshop.Products p
            ON p.ProductID = t.ProductID

        JOIN DBWorkshop.Countries c
            ON c.CountryID = ${partnerColumn}

        JOIN Capacity cap
            ON cap.ProductID = t.ProductID

        WHERE
            ${
                isImport
                    ? 't.ExporterID IS NOT NULL'
                    : 't.ImporterID IS NOT NULL'
            }

            AND ${partnerColumn} <> ?

            AND cap.RemainingCapacity > 0

            ${previousDealsFilter}

        ORDER BY ${ordering}
    `, params);

    return rows;
}



module.exports = {
    createImportRequest,
    createExportOffer,
    getOfferForUpdate,
    reduceOffer,
    deleteOffer,
    getOffersForCountry
};
