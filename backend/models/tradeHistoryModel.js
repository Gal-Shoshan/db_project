
async function recordTrade(
    connection,
    importerID,
    exporterID,
    productID,
    amount
) {
    await connection.execute(`
        INSERT INTO DBWorkshop.TradeHistory
            (ImporterID, ExporterID, ProductID, Amount)
        VALUES (?, ?, ?, ?)

        ON DUPLICATE KEY UPDATE
            Amount = Amount + VALUES(Amount)
    `, [importerID, exporterID, productID, amount]);
}


module.exports = {
    recordTrade
};
