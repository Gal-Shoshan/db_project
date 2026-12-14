async function getCountryByID(connection, countryID) {
    const [rows] = await connection.execute(`
        SELECT CountryID, CountryName
        FROM DBWorkshop.Countries
        WHERE CountryID = ?
    `, [countryID]);

    return rows[0] || null;
}

module.exports = {
    getCountryByID
};