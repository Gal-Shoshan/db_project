const express = require('express');
const router = express.Router();

const controller = require('../controllers/importController');

router.get(
    '/expected',
    controller.getExpectedImports
);

module.exports = router;