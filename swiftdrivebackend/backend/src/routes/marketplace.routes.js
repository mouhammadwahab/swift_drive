const express = require('express');
const router = express.Router();
const {
    getMarketplaceVehicles,
    getMarketplaceVehicleById,
    getMarketplaceVehicleReviews
} = require('../controllers/marketplace.controller');

router.get('/vehicles', getMarketplaceVehicles);
router.get('/vehicles/:id', getMarketplaceVehicleById);
router.get('/vehicles/:id/reviews', getMarketplaceVehicleReviews);

module.exports = router;
