const express = require('express');
const router = express.Router();
const {
    createBooking,
    getMyBookings,
    getBookingById,
    cancelBooking,
    getBookingStatistics,
    updatePaymentStatus,
    submitCustomerPreInspection,
    confirmPickupAfterPreRental,
    finishReturnInspection,
    createVehicleReviewForBooking,
    submitDriverReview
} = require('../controllers/userBooking.controller');
const { protect, authorize } = require('../middlewares/auth');
const { uploadInspectionImages, handleUploadError } = require('../middlewares/upload');

/**
 * USER BOOKING ROUTES
 * 
 * Base URL: /api/users/bookings
 * All routes require customer authentication
 */

// ==================== PROTECTED ROUTES ====================

// Get booking statistics
router.get('/statistics', protect, authorize('customer'), getBookingStatistics);

// Create new booking
router.post('/', protect, authorize('customer'), createBooking);

// Get all user bookings (with filters)
router.get('/', protect, authorize('customer'), getMyBookings);

// Self-drive: customer pre-rental photos + AI persistence (before confirm-pickup)
router.post(
    '/:id/pre-inspection',
    protect,
    authorize('customer'),
    uploadInspectionImages,
    handleUploadError,
    submitCustomerPreInspection
);

// Get single booking
router.get('/:id', protect, authorize('customer'), getBookingById);

router.patch('/:id/confirm-pickup', protect, authorize('customer'), confirmPickupAfterPreRental);
router.patch('/:id/finish-return', protect, authorize('customer'), finishReturnInspection);
router.post('/:id/review', protect, authorize('customer'), createVehicleReviewForBooking);
router.post('/:id/driver-review', protect, authorize('customer'), submitDriverReview);

// Cancel booking
router.put('/:id/cancel', protect, authorize('customer'), cancelBooking);

// Update payment status (for testing)
router.put('/:id/payment', protect, authorize('customer'), updatePaymentStatus);

module.exports = router;
