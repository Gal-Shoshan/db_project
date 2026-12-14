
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

    let partnerColumn;

    if (direction === 'import') {
        partnerColumn = 't.ExporterID';
    } else if (direction === 'export') {
        partnerColumn = 't.ImporterID';
    } else {
        throw new Error('Invalid trade direction');
    }

    const [rows] = await connection.execute(`
        SELECT
            t.TradeOfferID,
            t.ProductID,
            p.ProductName,
            t.ImporterID,
            t.ExporterID,
            ${partnerColumn} AS PartnerID,
            c.CountryName AS PartnerCountry,
            t.Amount

        FROM DBWorkshop.TradeOffer t

        JOIN DBWorkshop.Products p
            ON p.ProductID = t.ProductID

        JOIN DBWorkshop.Countries c
            ON c.CountryID = ${partnerColumn}

        WHERE
            ${
                direction === 'import'
                    ? 't.ExporterID IS NOT NULL'
                    : 't.ImporterID IS NOT NULL'
            }

          AND ${partnerColumn} <> ?

          ${previousDealsOnly ? `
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
          ` : ''}

        ORDER BY ${ordering}
    `, previousDealsOnly
        ? [countryID, countryID, countryID]
        : [countryID]
    );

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
