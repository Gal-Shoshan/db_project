const productionService = require('../services/productionService');

async function getExpectedProduction(req, res, next) {
    try {
        const countryID = req.countryID;

        const result = await productionService.getExpectedProduction(
            countryID,
            {
                sort: req.query.sort,
                increased: req.query.increased
            }
        );

        res.json(result);

    } catch (error) {
        next(error);
    }
}

module.exports = {
    getExpectedProduction
};