const express = require('express');
const router = express.Router();
const { createPaymentIntent, syncPaymentIntent } = require('../controllers/payment.controller');
const { protect, authorize } = require('../middlewares/auth');

router.post('/:paymentId/create-intent', protect, authorize('customer'), createPaymentIntent);
router.post('/:paymentId/sync-intent', protect, authorize('customer'), syncPaymentIntent);

module.exports = router;
