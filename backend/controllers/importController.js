const importService = require('../services/importService');

async function getExpectedImports(req, res, next) {
    try {
        const countryID = req.countryID;

        const result = await importService.getExpectedImports(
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
    getExpectedImports
};