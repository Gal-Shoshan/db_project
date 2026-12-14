const pool = require('../config/database');
const productionModel = require('../models/productionModel');

async function getExpectedProduction(countryID, options = {}) {
    const connection = await pool.getConnection();

    try {
        return await productionModel.getExpectedProduction(
            connection,
            countryID,
            options.sort || 'available_desc',
            options.increased === 'true'
        );
    } finally {
        connection.release();
    }
}

module.exports = {
    getExpectedProduction
};