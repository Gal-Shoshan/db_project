const tradeService = require('../services/tradeService');


// Create an import request.

async function createImportRequest(req, res, next) {
    try {
        const countryID = Number(req.body.countryID);
        const productID = Number(req.body.productID);
        const amount = Number(req.body.amount);

        if (
            !Number.isInteger(countryID) ||
            !Number.isInteger(productID) ||
            !Number.isFinite(amount)
        ) {
            return res.status(400).json({
                error: 'Invalid request parameters'
            });
        }

        const offerID = await tradeService.createImportRequest(
            countryID,
            productID,
            amount
        );

        res.status(201).json({
            message: 'Import request created',
            offerID
        });

    } catch (error) {
        next(error);
    }
}


// Create an export offer.

async function createExportOffer(req, res, next) {
    try {
        const countryID = Number(req.body.countryID);
        const productID = Number(req.body.productID);
        const amount = Number(req.body.amount);

        if (
            !Number.isInteger(countryID) ||
            !Number.isInteger(productID) ||
            !Number.isFinite(amount)
        ) {
            return res.status(400).json({
                error: 'Invalid request parameters'
            });
        }

        const offerID = await tradeService.createExportOffer(
            countryID,
            productID,
            amount
        );

        res.status(201).json({
            message: 'Export offer created',
            offerID
        });

    } catch (error) {
        next(error);
    }
}


// Get offers from other countries.

async function getTradeOffers(req, res, next) {
    try {
        const countryID = Number(req.params.countryID);

        const direction = req.query.direction;

        if (!Number.isInteger(countryID)) {
            return res.status(400).json({
                error: 'Invalid country ID'
            });
        }

        const result = await tradeService.getTradeOffers(
            countryID,
            direction,
            {
                sort: req.query.sort,
                filter: req.query.filter,
                previousDeals: req.query.previousDeals
            }
        );

        res.json(result);

    } catch (error) {
        next(error);
    }
}


// Fulfill an existing offer.

async function fulfillTrade(req, res, next) {
    try {
        const countryID = Number(req.body.countryID);
        const offerID = Number(req.params.offerID);
        const amount = Number(req.body.amount);
        const direction = req.body.direction;

        if (
            !Number.isInteger(countryID) ||
            !Number.isInteger(offerID) ||
            !Number.isFinite(amount)
        ) {
            return res.status(400).json({
                error: 'Invalid request parameters'
            });
        }

        const result = await tradeService.fulfillTrade(
            countryID,
            offerID,
            amount,
            direction
        );

        res.json({
            message: 'Trade completed successfully',
            trade: result
        });

    } catch (error) {
        next(error);
    }
}


module.exports = {
    createImportRequest,
    createExportOffer,
    getTradeOffers,
    fulfillTrade
};