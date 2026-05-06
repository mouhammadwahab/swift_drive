const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const {
    login,
    register,
    getProfile,
    updateProfile,
    changePassword,
    getRecentActivities,
    getLoginHistory,
    getPermissions,
    forgotPassword,
    resetPassword,
    updateNotifications
} = require('../../controllers/admin/adminAuth.controller');
const { protect, verifyAdmin } = require('../../middlewares/auth');

/**
 * ADMIN AUTHENTICATION & PROFILE ROUTES
 * 
 * Base URL: /api/admin/auth
 * 
 * Authentication: Email/Password only
 * First admin: POST /register when no admins exist. Additional admins: seed script or future invite flow.
 */

// Auth rate limiter - prevent brute force attacks
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 attempts per 15 minutes
    message: 'Too many login attempts, please try again later.',
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false
});

// ==================== PUBLIC AUTH ROUTES ====================

/**
 * Login admin user
 * @route POST /api/admin/auth/login
 * @access Public
 * Rate limited to prevent brute force
 */
router.post('/login', authLimiter, login);

/**
 * Create the first super admin (only when the Admin collection is empty)
 * @route POST /api/admin/auth/register
 * @access Public
 */
router.post('/register', authLimiter, register);

/**
 * Request password reset
 * @route POST /api/admin/auth/forgot-password
 * @access Public
 */
router.post('/forgot-password', authLimiter, forgotPassword);

/**
 * Reset password with token
 * @route POST /api/admin/auth/reset-password
 * @access Public
 */
router.post('/reset-password', authLimiter, resetPassword);

// ==================== PROTECTED ROUTES ====================

// All routes below require authentication and admin role
router.use(protect);
router.use(verifyAdmin);

/**
 * Get admin profile
 * @route GET /api/admin/auth/profile
 * @access Private (Admin)
 */
router.get('/profile', getProfile);

/**
 * Update admin profile
 * @route PUT /api/admin/auth/profile
 * @access Private (Admin)
 */
router.put('/profile', updateProfile);

/**
 * Change admin password
 * @route PUT /api/admin/auth/change-password
 * @access Private (Admin)
 */
router.put('/change-password', changePassword);

/**
 * Update notification preferences
 * @route PUT /api/admin/auth/notifications
 * @access Private (Admin)
 */
router.put('/notifications', updateNotifications);

/**
 * Get admin recent activities
 * @route GET /api/admin/auth/activities
 * @access Private (Admin)
 */
router.get('/activities', getRecentActivities);

/**
 * Get admin login history
 * @route GET /api/admin/auth/login-history
 * @access Private (Admin)
 */
router.get('/login-history', getLoginHistory);

/**
 * Get admin permissions
 * @route GET /api/admin/auth/permissions
 * @access Private (Admin)
 */
router.get('/permissions', getPermissions);

module.exports = router;
