const express = require('express');
const router = express.Router();

const controller = require('../controllers/tradeController');

// Retrieve available offers and requests.

router.get(
    '/:countryID/offers',
    controller.getTradeOffers
);


// Create new import request.

router.post(
    '/import-request',
    controller.createImportRequest
);


// Create new export offer.

router.post(
    '/export-offer',
    controller.createExportOffer
);


// Fulfill an existing offer or request.

router.post(
    '/:offerID/fulfill',
    controller.fulfillTrade
);

module.exports = router;