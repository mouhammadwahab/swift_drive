const express = require('express');
const router = express.Router();
const {
    checkAvailability,
    createBooking,
    getCustomerBookings,
    getBookingById,
    cancelBooking,
    getBookingSummary
} = require('../controllers/booking.controller');
const { protect, authorize } = require('../middlewares/auth');

// Public routes
router.post('/check-availability', checkAvailability);

// Protected routes (Customer)
router.use(protect);
router.use(authorize('customer'));

router.post('/', createBooking);
router.get('/', getCustomerBookings);
router.get('/:id', getBookingById);
router.get('/:id/summary', getBookingSummary);
router.patch('/:id/cancel', cancelBooking);

module.exports = router;
