/** Country-ID session creation. This identifies a country; it is not proof of identity. */
const pool = require('../config/database');
const { sign } = require('../middleware/auth');

async function login(req, res, next) {
    try {
        const countryID = Number(req.body.countryID);
        if (!Number.isSafeInteger(countryID) || countryID <= 0) {
            return res.status(400).json({ error: 'Provide a valid country ID.' });
        }

        const [rows] = await pool.execute(
            'SELECT CountryID, CountryName FROM DBWorkshop.Countries WHERE CountryID = ?',
            [countryID]
        );
        const country = rows[0];
        if (!country) return res.status(401).json({ error: 'Country ID not found.' });

        const token = sign({ countryID: country.CountryID, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 });
        res.json({ token, user: country });
    } catch (error) {
        next(error);
    }
}

module.exports = { login };
