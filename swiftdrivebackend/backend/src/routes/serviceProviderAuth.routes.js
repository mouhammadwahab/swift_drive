const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const {
    register,
    login,
    getProfile,
    updateProfile,
    changePassword,
    getStatistics,
    acceptTerms,
    getAgreementStatus,
    forgotPassword,
    resetPassword,
    updateNotifications
} = require('../controllers/serviceProviderAuth.controller');
const { getMySalesAnalytics } = require('../controllers/providerAnalytics.controller');
const { protectServiceProvider } = require('../middlewares/auth');

/**
 * SERVICE PROVIDER (MARKETPLACE OWNER) AUTHENTICATION & PROFILE ROUTES
 * 
 * Base URL: /api/service-providers
 * 
 * Authentication: Email/Password (no OAuth)
 * 
 * Flow:
 * 1. Service provider signs up with business details
 * 2. Account created with 'pending' verification status
 * 3. Admin verifies documents
 * 4. After verification, provider can login and manage vehicles
 */

// Auth rate limiter - prevent brute force attacks (enforced in production only;
// local dev hits login often for marketplace token refresh).
const enforceSpAuthLimit = process.env.NODE_ENV === 'production';
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 requests per 15 minutes
    message: 'Too many authentication attempts, please try again later.',
    skipSuccessfulRequests: true,
    standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
    legacyHeaders: false, // Disable `X-RateLimit-*` headers
    skip: () => !enforceSpAuthLimit,
});

// ==================== PUBLIC AUTH ROUTES ====================

/**
 * Register service provider
 * @route POST /api/service-providers/auth/register
 * @access Public
 * Rate limited to prevent abuse
 */
router.post('/auth/register', authLimiter, register);

/**
 * Login service provider
 * @route POST /api/service-providers/auth/login
 * @access Public
 * Rate limited to prevent brute force
 */
router.post('/auth/login', authLimiter, login);

// ==================== PROTECTED ROUTES ====================

/**
 * Get service provider profile
 * @route GET /api/service-providers/profile
 * @access Private (ServiceProvider)
 */
router.get('/profile', protectServiceProvider, getProfile);

/**
 * Update service provider profile
 * @route PUT /api/service-providers/profile
 * @access Private (ServiceProvider)
 */
router.put('/profile', protectServiceProvider, updateProfile);

/**
 * Change password
 * @route PUT /api/service-providers/auth/change-password
 * @access Private (ServiceProvider)
 */
router.put('/auth/change-password', protectServiceProvider, changePassword);

/**
 * Update notification preferences
 * @route PUT /api/service-providers/notifications
 * @access Private (ServiceProvider)
 */
router.put('/notifications', protectServiceProvider, updateNotifications);

/**
 * Get provider statistics/dashboard
 * @route GET /api/service-providers/stats
 * @access Private (ServiceProvider)
 */
router.get('/stats', protectServiceProvider, getStatistics);

/**
 * Sales from completed payments (same aggregates as admin per-provider view)
 * @route GET /api/service-providers/analytics/sales
 */
router.get('/analytics/sales', protectServiceProvider, getMySalesAnalytics);

// ==================== AGREEMENT ROUTES ====================

/**
 * Accept terms and conditions
 * @route POST /api/service-providers/agree-terms
 * @access Private (ServiceProvider)
 */
router.post('/agree-terms', protectServiceProvider, acceptTerms);

/**
 * Get agreement status
 * @route GET /api/service-providers/agreement-status
 * @access Private (ServiceProvider)
 */
router.get('/agreement-status', protectServiceProvider, getAgreementStatus);

// ==================== PASSWORD RESET ROUTES ====================

/**
 * Request password reset
 * @route POST /api/service-providers/auth/forgot-password
 * @access Public
 * 
 * Body: { "email": "provider@example.com" }
 * Response: { "resetToken": "...", "expiresIn": 3600 }
 */
router.post('/auth/forgot-password', authLimiter, forgotPassword);

/**
 * Reset password with token
 * @route POST /api/service-providers/auth/reset-password
 * @access Public
 * 
 * Body: {
 *   "email": "provider@example.com",
 *   "resetToken": "token_from_email",
 *   "newPassword": "newpass123",
 *   "confirmPassword": "newpass123"
 * }
 */
router.post('/auth/reset-password', authLimiter, resetPassword);

module.exports = router;
