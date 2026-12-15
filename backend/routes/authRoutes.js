/** Public endpoint for creating a country-ID session. */
const express = require('express');
const controller = require('../controllers/authController');
const router = express.Router();

router.post('/login', controller.login);

module.exports = router;
