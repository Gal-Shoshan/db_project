/** Returns production capacity after subtracting completed exports and open export offers. */
const SORT_OPTIONS = {
    name: 'p.ProductName ASC',
    available_desc: 'AvailableAmount DESC',
    available_asc: 'AvailableAmount ASC',
    average_desc: 'AverageProduction DESC',
    average_asc: 'AverageProduction ASC'
};

async function getExpectedProduction(connection, countryID, sort = 'available_desc', increasedOnly = false) {
    const orderBy = SORT_OPTIONS[sort] || SORT_OPTIONS.available_desc;
    const [rows] = await connection.execute(`
        WITH ProductionAverages AS (
            SELECT CountryID, ProductID,
                   AVG(\`Produced (tonnes)\`) AS AverageProduction,
                   MAX(Year) AS LatestYear
            FROM DBWorkshop.Production
            WHERE CountryID = ? AND Year < YEAR(CURDATE())
            GROUP BY CountryID, ProductID
        ),
        CompletedExports AS (
            SELECT ProductID, SUM(Amount) AS ExportedAmount
            FROM DBWorkshop.TradeHistory
            WHERE ExporterID = ?
            GROUP BY ProductID
        ),
        OpenOffers AS (
            SELECT ProductID, SUM(Amount) AS OfferedAmount
            FROM DBWorkshop.TradeOffer
            WHERE ExporterID = ?
            GROUP BY ProductID
        )
        SELECT p.ProductID, p.ProductName,
               a.AverageProduction, a.LatestYear,
               latest.\`Produced (tonnes)\` AS LatestProduction,
               COALESCE(e.ExportedAmount, 0) AS ExportedAmount,
               COALESCE(o.OfferedAmount, 0) AS OpenOffers,
               a.AverageProduction - COALESCE(e.ExportedAmount, 0) - COALESCE(o.OfferedAmount, 0) AS AvailableAmount
        FROM ProductionAverages a
        JOIN DBWorkshop.Products p ON p.ProductID = a.ProductID
        JOIN DBWorkshop.Production latest
          ON latest.CountryID = a.CountryID AND latest.ProductID = a.ProductID AND latest.Year = a.LatestYear
        LEFT JOIN CompletedExports e ON e.ProductID = a.ProductID
        LEFT JOIN OpenOffers o ON o.ProductID = a.ProductID
        WHERE a.AverageProduction > 0
        ${increasedOnly ? 'AND latest.\`Produced (tonnes)\` > a.AverageProduction' : ''}
        HAVING AvailableAmount > 0
        ORDER BY ${orderBy}
    `, [countryID, countryID, countryID]);
    return rows;
}

module.exports = { getExpectedProduction };
