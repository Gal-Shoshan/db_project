const pool = require('../config/database');
const importModel = require('../models/importModel');

async function getExpectedImports(countryID, options = {}) {
    const connection = await pool.getConnection();

    try {
        return await importModel.getExpectedImports(
            connection,
            countryID,
            new Date().getFullYear(),
            options.sort || 'name',
            options.increased === 'true'
        );
    } finally {
        connection.release();
    }
}

module.exports = {
    getExpectedImports
};