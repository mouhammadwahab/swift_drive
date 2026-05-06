const express = require('express');
const router = express.Router();
const {
    getProviderBookings,
    confirmBooking,
    rejectBooking,
    startBooking,
    completeBooking,
    confirmCashPayment,
} = require('../controllers/providerBooking.controller');
const { protectServiceProvider } = require('../middlewares/auth');
const { uploadInspectionImages, handleUploadError } = require('../middlewares/upload');

function multipartCompleteUpload(req, res, next) {
    const ct = req.headers['content-type'] || '';
    if (ct.includes('multipart/form-data')) {
        return uploadInspectionImages(req, res, next);
    }
    return next();
}

// Apply service provider protection to all routes
router.use(protectServiceProvider);

// Bookings management (GET /statistics and GET /:id are registered on app.js for Express 5 compatibility)
router.get('/', getProviderBookings);
router.patch('/:id/confirm', confirmBooking);
router.patch('/:id/reject', rejectBooking);
router.patch('/:id/start', startBooking);
router.patch('/:id/complete', multipartCompleteUpload, handleUploadError, completeBooking);
router.patch('/:id/confirm-cash-payment', confirmCashPayment);

module.exports = router;
