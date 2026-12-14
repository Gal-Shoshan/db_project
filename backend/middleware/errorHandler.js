function errorHandler(err, req, res, next) {
    console.error(err);

    if (res.headersSent) {
        return next(err);
    }

    const message = err.message || 'Internal server error';

    let status = 500;

    if (
        message.includes('Invalid') ||
        message.includes('exceeds') ||
        message.includes('Cannot trade') ||
        message.includes('no available') ||
        message.includes('no expected') ||
        message.includes('does not exist')
    ) {
        status = 400;
    }

    res.status(status).json({
        error: message
    });
}

module.exports = errorHandler;