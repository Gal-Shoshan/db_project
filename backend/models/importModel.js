
const pool = require('../config/database');

const SORT_OPTIONS = {
    name: 'p.ProductName ASC',
    needed_desc: 'NeededAmount DESC',
    needed_asc: 'NeededAmount ASC',
    average_desc: 'AverageImport DESC',
    average_asc: 'AverageImport ASC'
};

async function getExpectedImports(
    connection,
    countryID,
    year,
    sort = 'name',
    increasedOnly = false
) {
    const orderBy = SORT_OPTIONS[sort] || SORT_OPTIONS.name;

    const [rows] = await connection.execute(`
        WITH ImportAverages AS (
            SELECT
                CountryID,
                ProductID,
                AVG(\`Amount (tonnes)\`) AS AverageImport,
                MAX(Year) AS LatestYear
            FROM DBWorkshop.Imports
            WHERE CountryID = ?
            GROUP BY CountryID, ProductID
        ),

        CompletedImports AS (
            SELECT
                ProductID,
                \`Amount (tonnes)\` AS CompletedAmount
            FROM DBWorkshop.Imports
            WHERE CountryID = ?
              AND Year = ?
        ),

        OrderedImports AS (
            SELECT
                ProductID,
                SUM(Amount) AS OrderedAmount
            FROM DBWorkshop.TradeOffer
            WHERE ImporterID = ?
            GROUP BY ProductID
        )

        SELECT
            p.ProductID,
            p.ProductName,

            a.AverageImport,
            a.LatestYear,

            COALESCE(c.CompletedAmount, 0) AS CompletedAmount,
            COALESCE(o.OrderedAmount, 0) AS OrderedAmount,

            a.AverageImport
                - COALESCE(c.CompletedAmount, 0)
                - COALESCE(o.OrderedAmount, 0)
                AS NeededAmount,

            latest.\`Amount (tonnes)\` AS LatestAmount

        FROM ImportAverages a

        JOIN DBWorkshop.Products p
            ON p.ProductID = a.ProductID

        JOIN DBWorkshop.Imports latest
            ON latest.CountryID = a.CountryID
            AND latest.ProductID = a.ProductID
            AND latest.Year = a.LatestYear

        LEFT JOIN CompletedImports c
            ON c.ProductID = a.ProductID

        LEFT JOIN OrderedImports o
            ON o.ProductID = a.ProductID

        WHERE a.AverageImport > 0

        ${increasedOnly ? `
            AND latest.\`Amount (tonnes)\` >= a.AverageImport * 2
        ` : ''}

        ORDER BY ${orderBy}
    `, [countryID, countryID, year, countryID]);

    return rows;
}


async function addCompletedImport(
    connection,
    countryID,
    productID,
    year,
    amount
) {
    await connection.execute(`
        INSERT INTO DBWorkshop.Imports
            (CountryID, ProductID, Year, \`Amount (tonnes)\`)
        VALUES (?, ?, ?, ?)

        ON DUPLICATE KEY UPDATE
            \`Amount (tonnes)\` =
                \`Amount (tonnes)\` + VALUES(\`Amount (tonnes)\`)
    `, [countryID, productID, year, amount]);
}


module.exports = {
    getExpectedImports,
    addCompletedImport
};
