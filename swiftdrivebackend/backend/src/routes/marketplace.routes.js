const express = require('express');
const router = express.Router();
const {
    getMarketplaceVehicles,
    getMarketplaceVehicleById,
    getMarketplaceVehicleReviews
} = require('../controllers/marketplace.controller');
const {
    listShowroomDrivers,
    getShowroomAnalytics,
    listShowroomReviews
} = require('../controllers/showroomPublic.controller');

router.get('/vehicles', getMarketplaceVehicles);
router.get('/vehicles/:id', getMarketplaceVehicleById);
router.get('/vehicles/:id/reviews', getMarketplaceVehicleReviews);

router.get('/showrooms/:ownerId/drivers', listShowroomDrivers);
router.get('/showrooms/:ownerId/analytics', getShowroomAnalytics);
router.get('/showrooms/:ownerId/reviews', listShowroomReviews);

module.exports = router;
