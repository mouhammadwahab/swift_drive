const express = require('express');
const router = express.Router();
const {
    addVehicle,
    getVehicles,
    getVehicleById,
    updateVehicle,
    deleteVehicle,
    updateAvailability,
    updatePricing,
    addImages,
    deleteImage,
    getVehicleStatistics,
    getFleetSummary
} = require('../controllers/vehicle.controller');
const { protectServiceProvider, checkVerification } = require('../middlewares/auth');
const { uploadMultiple, handleUploadError } = require('../middlewares/upload');

// Apply service provider protection to all routes
router.use(protectServiceProvider);

// Fleet summary - must be before /:id routes
router.get('/summary', getFleetSummary);

// CRUD operations
router.post('/', uploadMultiple, handleUploadError, addVehicle);
router.get('/', getVehicles);
router.get('/:id', getVehicleById);
router.put('/:id', updateVehicle);
router.delete('/:id', deleteVehicle);

// Specific updates
router.patch('/:id/availability', updateAvailability);
router.patch('/:id/pricing', updatePricing);

// Images management
router.post('/:id/images', uploadMultiple, handleUploadError, addImages);
router.delete('/:id/images/:imageId', deleteImage);

// Statistics
router.get('/:id/statistics', getVehicleStatistics);

module.exports = router;
