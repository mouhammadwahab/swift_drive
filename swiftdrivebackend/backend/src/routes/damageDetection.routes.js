const express = require('express');
const router = express.Router();
const damageDetectionController = require('../controllers/damageDetection.controller');
const { protect, authorize } = require('../middlewares/auth');
const { uploadInspectionImages, uploadSingle } = require('../middlewares/upload');

// Health check - public
router.get('/health', damageDetectionController.checkHealth);

// Proxy to ai-fyp POST /compare (JSON body)
router.post(
    '/ai/compare',
    protect,
    authorize('admin', 'service_provider'),
    damageDetectionController.aiCompareProxy
);

// Detect damage from single image
router.post(
    '/detect',
    protect,
    uploadSingle,
    damageDetectionController.detectDamage
);

// Pre-rental inspection (upload multiple images)
router.post(
    '/pre-rental/:bookingId',
    protect,
    authorize('admin', 'service_provider'),
    uploadInspectionImages,
    damageDetectionController.submitPreRentalInspection
);

// Post-rental inspection (upload multiple images and compare)
router.post(
    '/post-rental/:bookingId',
    protect,
    authorize('admin', 'service_provider'),
    uploadInspectionImages,
    damageDetectionController.submitPostRentalInspection
);

// Get comparison results
router.get(
    '/comparison/:bookingId',
    protect,
    damageDetectionController.getComparison
);

// Generate PDF report
router.get(
    '/report/:bookingId',
    protect,
    damageDetectionController.generateReport
);

module.exports = router;
