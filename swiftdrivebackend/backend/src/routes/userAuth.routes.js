const express = require('express');
const router = express.Router();
const {
    registerWithFirebase,
    getProfileByFirebaseUid,
    getProfile,
    getMe,
    updateProfile,
    updateNotifications,
    addDriverLicense,
    getDriverLicense,
    addPaymentMethod,
    getPaymentMethods,
    deletePaymentMethod,
    getBookingStats,
    updateDeviceToken
} = require('../controllers/userAuth.controller');
const { getCustomerSpending } = require('../controllers/userAnalytics.controller');
const {
    listMyNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification
} = require('../controllers/userNotifications.controller');
const { protect, verifyCustomer } = require('../middlewares/auth');

/**
 * CUSTOMER USER AUTHENTICATION & PROFILE ROUTES
 * 
 * Base URL: /api/users
 * 
 * Firebase OAuth Flow:
 * 1. Mobile app authenticates with Firebase
 * 2. Frontend sends Firebase UID to backend
 * 3. Backend creates/updates customer profile
 * 4. Backend issues JWT token
 */

// ==================== PUBLIC ROUTES ====================

/**
 * Register/Create customer profile with Firebase UID
 * @route POST /api/users/auth/register
 * @access Public (Firebase authenticated)
 */
router.post('/auth/register', registerWithFirebase);

/**
 * Look up customer by Firebase UID (public; used before JWT exists)
 * @route GET /api/users/profile/firebase/:firebaseUid
 */
router.get('/profile/firebase/:firebaseUid', getProfileByFirebaseUid);

// ==================== PROTECTED ROUTES ====================

/**
 * Current user (expanded profile + relations)
 * @route GET /api/users/me
 */
router.get('/me', protect, verifyCustomer, getMe);

/**
 * Get current customer profile
 * @route GET /api/users/profile
 * @access Private (Customer)
 */
router.get('/profile', protect, verifyCustomer, getProfile);

/**
 * Update customer profile
 * @route PUT /api/users/profile
 * @access Private (Customer)
 */
router.put('/profile', protect, verifyCustomer, updateProfile);

/**
 * In-app notification inbox
 */
router.get('/notifications', protect, verifyCustomer, listMyNotifications);
router.post('/notifications/read-all', protect, verifyCustomer, markAllNotificationsRead);
router.patch('/notifications/:id/read', protect, verifyCustomer, markNotificationRead);
router.delete('/notifications/:id', protect, verifyCustomer, deleteNotification);

/**
 * Update notification channel preferences (email/sms/push toggles)
 * @route PUT /api/users/notification-preferences
 */
router.put('/notification-preferences', protect, verifyCustomer, updateNotifications);

// ==================== DRIVER LICENSE ROUTES ====================

/**
 * Add/Update driver license
 * @route POST /api/users/driver-license
 * @access Private (Customer)
 */
router.post('/driver-license', protect, verifyCustomer, addDriverLicense);

/**
 * Get driver license information
 * @route GET /api/users/driver-license
 * @access Private (Customer)
 */
router.get('/driver-license', protect, verifyCustomer, getDriverLicense);

// ==================== PAYMENT METHODS ROUTES ====================

/**
 * Add payment method
 * @route POST /api/users/payment-methods
 * @access Private (Customer)
 */
router.post('/payment-methods', protect, verifyCustomer, addPaymentMethod);

/**
 * Get payment methods
 * @route GET /api/users/payment-methods
 * @access Private (Customer)
 */
router.get('/payment-methods', protect, verifyCustomer, getPaymentMethods);

/**
 * Delete payment method
 * @route DELETE /api/users/payment-methods/:methodId
 * @access Private (Customer)
 */
router.delete('/payment-methods/:methodId', protect, verifyCustomer, deletePaymentMethod);

// ==================== STATISTICS ROUTES ====================

/**
 * Get customer booking statistics
 * @route GET /api/users/stats
 * @access Private (Customer)
 */
router.get('/stats', protect, verifyCustomer, getBookingStats);

/**
 * Spending analytics (completed Stripe / Payment records)
 * @route GET /api/users/analytics/spending
 */
router.get('/analytics/spending', protect, verifyCustomer, getCustomerSpending);

// ==================== DEVICE MANAGEMENT ====================

/**
 * Update Firebase device token for push notifications
 * @route PUT /api/users/device-token
 * @access Private (Customer)
 * 
 * Body: { "deviceToken": "fcm_token_from_flutter" }
 * Used for Flutter app to receive push notifications
 */
router.put('/device-token', protect, verifyCustomer, updateDeviceToken);

module.exports = router;
