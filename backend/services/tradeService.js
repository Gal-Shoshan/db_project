
const pool = require('../config/database');

const importModel = require('../models/importModel');
const productionModel = require('../models/productionModel');
const offerModel = require('../models/tradeOfferModel');
const historyModel = require('../models/tradeHistoryModel');

const currentYear = () => new Date().getFullYear();

function validatePositiveAmount(amount) {
    if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-8
    ) {
        throw new Error(
            'Amount must be positive and have at most 2 decimal places'
        );
    }
}


// --------------------------------------------------
// CREATE IMPORT REQUEST
// --------------------------------------------------

async function createImportRequest(countryID, productID, amount) {

    validatePositiveAmount(amount);

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        await connection.execute('SELECT CountryID FROM DBWorkshop.Countries WHERE CountryID = ? FOR UPDATE', [countryID]);

        // Retrieve the country's current import requirements.

        const imports = await importModel.getExpectedImports(
            connection,
            countryID,
            currentYear(),
            'name',
            false
        );

        const product = imports.find(
            item => item.ProductID === productID
        );

        if (!product) {
            throw new Error('Product has no expected import requirement');
        }

        if (amount > product.NeededAmount) {
            throw new Error('Amount exceeds remaining import need');
        }

        const offerID = await offerModel.createImportRequest(
            connection,
            countryID,
            productID,
            amount
        );

        await connection.commit();

        return offerID;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}


// --------------------------------------------------
// CREATE EXPORT OFFER
// --------------------------------------------------

async function createExportOffer(countryID, productID, amount) {

    validatePositiveAmount(amount);

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        await connection.execute('SELECT CountryID FROM DBWorkshop.Countries WHERE CountryID = ? FOR UPDATE', [countryID]);

        const production =
            await productionModel.getExpectedProduction(
                connection,
                countryID,
                'available_desc',
                false
            );

        const product = production.find(
            item => item.ProductID === productID
        );

        if (!product) {
            throw new Error('Product has no available production');
        }

        if (amount > product.AvailableAmount) {
            throw new Error('Amount exceeds available production');
        }

        const offerID = await offerModel.createExportOffer(
            connection,
            countryID,
            productID,
            amount
        );

        await connection.commit();

        return offerID;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}


// --------------------------------------------------
// GET TRADE OFFERS
// --------------------------------------------------

async function getTradeOffers(countryID, direction, options = {}) {

    const connection = await pool.getConnection();

    try {

        const rows = await offerModel.getOffersForCountry(
            connection,
            countryID,
            direction,
            options.sort || 'amount_desc',
            options.previousDeals === 'true'
        );

        // Get the current country's capacity for every product.

        let capacities;

        if (direction === 'import') {

            capacities = await importModel.getExpectedImports(
                connection,
                countryID,
                currentYear(),
                'name',
                false
            );

        } else if (direction === 'export') {

            capacities = await productionModel.getExpectedProduction(
                connection,
                countryID,
                'available_desc',
                false
            );

        } else {
            throw new Error('Invalid trade direction');
        }

        const capacityMap = new Map(
            capacities.map(product => [
                product.ProductID,
                Math.max(
                    0,
                    Number(
                        direction === 'import'
                            ? product.NeededAmount
                            : product.AvailableAmount
                    )
                )
            ])
        );

        const result = rows.map(offer => {

            const capacity = capacityMap.get(offer.ProductID) || 0;

            const maxFulfillable = Math.min(
                Number(offer.Amount),
                capacity
            );

            return {
                ...offer,
                Amount: Number(offer.Amount),
                Capacity: capacity,
                MaxFulfillable: maxFulfillable
            };
        });

        // Filter 1:
        // Only offers that can be fulfilled completely.

        let filtered = result;

        if (options.filter === 'complete') {
            filtered = filtered.filter(
                offer => offer.Amount <= offer.Capacity
            );
        }

        // Filter 2:
        // Only offers large enough to satisfy our entire
        // remaining need / available production.

        else if (options.filter === 'cover') {
            filtered = filtered.filter(
                offer =>
                    offer.Capacity > 0 &&
                    offer.Amount >= offer.Capacity
            );
        }

        // Otherwise, no quantity filter.

        return filtered;

    } finally {
        connection.release();
    }
}


// --------------------------------------------------
// FULFILL TRADE OFFER
// --------------------------------------------------

async function fulfillTrade(
    countryID,
    offerID,
    amount,
    direction
) {

    validatePositiveAmount(amount);

    if (!['import', 'export'].includes(direction)) {
        throw new Error('Invalid trade direction');
    }

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        // 1. Lock the selected offer.

        const offer = await offerModel.getOfferForUpdate(
            connection,
            offerID
        );

        if (!offer) {
            throw new Error('Trade offer does not exist');
        }

        let importerID;
        let exporterID;

        // 2. Determine the countries involved.

        if (direction === 'import') {

            // We are importing.
            // The selected record must be an export offer.

            if (
                offer.ExporterID === null ||
                offer.ImporterID !== null
            ) {
                throw new Error('Selected record is not an export offer');
            }

            importerID = countryID;
            exporterID = offer.ExporterID;

        } else {

            // We are exporting.
            // The selected record must be an import request.

            if (
                offer.ImporterID === null ||
                offer.ExporterID !== null
            ) {
                throw new Error('Selected record is not an import request');
            }

            importerID = offer.ImporterID;
            exporterID = countryID;
        }

        if (importerID === exporterID) {
            throw new Error('Cannot trade with yourself');
        }

        // Serialize capacity-changing operations for both countries in a stable order.
        for (const id of [importerID, exporterID].sort((a, b) => a - b)) {
            await connection.execute(
                'SELECT CountryID FROM DBWorkshop.Countries WHERE CountryID = ? FOR UPDATE',
                [id]
            );
        }

        // 3. Check selected offer quantity.

        if (amount > Number(offer.Amount)) {
            throw new Error('Amount exceeds remaining offer quantity');
        }

        // 4. Check our own import need or export capacity.

        if (direction === 'import') {

            const imports = await importModel.getExpectedImports(
                connection,
                countryID,
                currentYear(),
                'name',
                false
            );

            const product = imports.find(
                item => item.ProductID === offer.ProductID
            );

            if (
                !product ||
                amount > Number(product.NeededAmount)
            ) {
                throw new Error('Amount exceeds remaining import need');
            }

        } else {

            const production =
                await productionModel.getExpectedProduction(
                    connection,
                    countryID,
                    'available_desc',
                    false
                );

            const product = production.find(
                item => item.ProductID === offer.ProductID
            );

            if (
                !product ||
                amount > Number(product.AvailableAmount)
            ) {
                throw new Error('Amount exceeds available production');
            }
        }

        // 5. Reduce the selected offer.

        const affectedRows = await offerModel.reduceOffer(
            connection,
            offerID,
            amount
        );

        if (affectedRows !== 1) {
            throw new Error('Failed to update trade offer');
        }

        // 6. Record the completed import.

        await importModel.addCompletedImport(
            connection,
            importerID,
            offer.ProductID,
            currentYear(),
            amount
        );

        // 7. Record the completed trade.

        await historyModel.recordTrade(
            connection,
            importerID,
            exporterID,
            offer.ProductID,
            amount
        );

        // 8. Delete the offer if fully satisfied.

        const fulfilledCents = Math.round(amount * 100);
const offerCents = Math.round(Number(offer.Amount) * 100);

if (fulfilledCents >= offerCents) {
    await offerModel.deleteOffer(
        connection,
        offerID
    );
}

        // 9. Commit everything together.

        await connection.commit();

        return {
            offerID,
            importerID,
            exporterID,
            productID: offer.ProductID,
            amount,
            status: 'completed'
        };

    } catch (error) {

        await connection.rollback();
        throw error;

    } finally {

        connection.release();
    }
}


module.exports = {
    createImportRequest,
    createExportOffer,
    getTradeOffers,
    fulfillTrade
};
