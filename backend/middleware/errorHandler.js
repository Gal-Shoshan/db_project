/** Converts expected application errors into client responses and logs server failures. */
function errorHandler(err, req, res, next) {
    if (res.headersSent) return next(err);
    let status = err.statusCode || 500;
    if (!err.statusCode && err.code === 'ER_DUP_ENTRY') status = 409;
    if (!err.statusCode && /Invalid|exceeds|Cannot trade|no available|no expected|does not exist|not an export offer|not an import request|positive number|positive whole number|Failed to update trade offer/i.test(err.message || '')) status = 400;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
}
module.exports = errorHandler;
