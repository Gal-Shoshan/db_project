/** Verifies a signed country-ID session and attaches its country to the request. */
const crypto = require('node:crypto');
const pool = require('../config/database');

function sign(payload) {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = crypto.createHmac('sha256', process.env.AUTH_SECRET).update(body).digest('base64url');
    return `${body}.${signature}`;
}

function verify(token) {
    const [body, signature] = String(token || '').split('.');
    if (!body || !signature) return null;

    const expected = crypto.createHmac('sha256', process.env.AUTH_SECRET).update(body).digest();
    let actual;
    try { actual = Buffer.from(signature, 'base64url'); } catch { return null; }
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;

    try {
        const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
        return Number.isSafeInteger(payload.countryID) && payload.countryID > 0 && payload.exp > Date.now()
            ? payload
            : null;
    } catch {
        return null;
    }
}

async function requireAuth(req, res, next) {
    const token = req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7)
        : null;
    const payload = verify(token);
    if (!payload) return res.status(401).json({ error: 'A valid country session is required.' });

    try {
        const [rows] = await pool.execute(
            'SELECT CountryID, CountryName FROM DBWorkshop.Countries WHERE CountryID = ?',
            [payload.countryID]
        );
        if (!rows[0]) return res.status(401).json({ error: 'Country no longer exists.' });
        req.countryID = rows[0].CountryID;
        req.country = rows[0];
        next();
    } catch (error) {
        next(error);
    }
}

module.exports = { sign, verify, requireAuth };
