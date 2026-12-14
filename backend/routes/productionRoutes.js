const express = require('express');
const router = express.Router();

const controller = require('../controllers/productionController');

router.get(
    '/:countryID/expected',
    controller.getExpectedProduction
);

module.exports = router;