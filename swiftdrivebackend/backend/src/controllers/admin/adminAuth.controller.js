/**
 * ADMIN AUTHENTICATION CONTROLLER
 * 
 * Handles admin user authentication and profile management
 * 
 * Admin Roles:
 * - super_admin: Full system access, can manage admins
 * - admin: Can manage users, providers, vehicles, verify documents
 * - moderator: Can moderate content, handle disputes
 * 
 * Authentication: Email/Password only
 * Session: JWT tokens with Redis caching
 */

const { Admin } = require('../../models');
const { 
    generateTokensByRole, 
    comparePassword,
    cacheUserSession,
    invalidateUserSession,
    generatePasswordResetToken,
    verifyPasswordResetToken,
    invalidatePasswordResetToken,
    hashPassword
} = require('../../services/authService');
const { 
    sendSuccess, 
    sendError, 
    sendAuthResponse, 
    sanitizeUser, 
    asyncHandler 
} = require('../../services/responseService');

// ==================== AUTHENTICATION ====================

/**
 * @desc    Login admin user
 * @route   POST /api/admin/auth/login
 * @access  Public
 * 
 * Expected body:
 * {
 *   "email": "admin@swiftdrive.com",
 *   "password": "securePassword123"
 * }
 */
exports.login = asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    // Validation
    if (!email || !password) {
        return sendError(res, 400, 'Please provide email and password');
    }

    try {
        // Find admin with password selected
        const admin = await Admin.findOne({ email: email.toLowerCase() }).select('+password');

        if (!admin) {
            return sendError(res, 401, 'Invalid email or password');
        }

        // Verify password
        const isPasswordValid = await comparePassword(password, admin.password);
        if (!isPasswordValid) {
            return sendError(res, 401, 'Invalid email or password');
        }

        // Check if admin account is active
        if (!admin.isActive) {
            return sendError(res, 403, 'Your admin account has been deactivated. Please contact super admin.');
        }

        // Update last login
        admin.lastLogin = new Date();
        admin.loginHistory.push({
            timestamp: new Date(),
            ipAddress: req.ip,
            userAgent: req.get('user-agent')
        });

        // Keep only last 50 login entries
        if (admin.loginHistory.length > 50) {
            admin.loginHistory = admin.loginHistory.slice(-50);
        }

        await admin.save();

        // Generate JWT token
        const token = generateTokensByRole.admin(admin._id, admin.adminLevel);

        // Cache admin session
        cacheUserSession(admin._id, 'admin', sanitizeUser(admin, 'admin'), 7200); // 2 hours

        // Send success response
        sendAuthResponse(
            res,
            200,
            'Login successful',
            {
                ...sanitizeUser(admin, 'admin'),
                permissions: admin.permissions,
                adminLevel: admin.adminLevel
            },
            token
        );
    } catch (error) {
        return sendError(res, 500, 'Login failed', error);
    }
});

/**
 * @desc    Bootstrap first admin (no JWT). Disabled once any admin exists.
 * @route   POST /api/admin/auth/register
 * @access  Public (only when Admin collection is empty)
 */
exports.register = asyncHandler(async (req, res) => {
    const { firstName, lastName, email, phone, password } = req.body;

    if (!firstName || !lastName || !email || !phone || !password) {
        return sendError(res, 400, 'Please provide firstName, lastName, email, phone, and password');
    }

    const existingCount = await Admin.countDocuments();
    if (existingCount > 0) {
        return sendError(
            res,
            403,
            'Admin self-registration is disabled. Sign in with an existing admin account or use the seed script.'
        );
    }

    const emailLower = String(email).toLowerCase().trim();
    const phoneDigits = String(phone).replace(/\D/g, '');

    try {
        const admin = await Admin.create({
            firstName: String(firstName).trim(),
            lastName: String(lastName).trim(),
            email: emailLower,
            phone: phoneDigits,
            password,
            role: 'admin',
            adminLevel: 'super_admin',
            permissions: {
                manageUsers: true,
                manageOwners: true,
                manageVehicles: true,
                manageBookings: true,
                viewReports: true,
                manageDamageReports: true,
                managePayments: true,
                systemSettings: true,
                manageAdmins: true
            },
            isActive: true
        });

        const token = generateTokensByRole.admin(admin._id, admin.adminLevel);
        cacheUserSession(admin._id, 'admin', sanitizeUser(admin, 'admin'), 7200);

        sendAuthResponse(
            res,
            201,
            'Admin account created successfully',
            {
                ...sanitizeUser(admin, 'admin'),
                permissions: admin.permissions,
                adminLevel: admin.adminLevel
            },
            token
        );
    } catch (error) {
        if (error.code === 11000) {
            return sendError(res, 400, 'An admin with this email already exists');
        }
        if (error.name === 'ValidationError') {
            const first = Object.values(error.errors || {})[0];
            return sendError(res, 400, first?.message || 'Validation failed');
        }
        return sendError(res, 500, 'Registration failed', error);
    }
});

// ==================== PROFILE MANAGEMENT ====================

/**
 * @desc    Get admin profile
 * @route   GET /api/admin/auth/profile
 * @access  Private (Admin)
 */
exports.getProfile = asyncHandler(async (req, res) => {
    try {
        const admin = await Admin.findById(req.user._id);

        if (!admin) {
            return sendError(res, 404, 'Admin profile not found');
        }

        sendSuccess(res, 200, 'Profile retrieved successfully', {
            ...sanitizeUser(admin, 'admin'),
            permissions: admin.permissions,
            recentActivities: admin.recentActivities.slice(0, 10) // Last 10 activities
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to retrieve profile', error);
    }
});

/**
 * @desc    Update admin profile
 * @route   PUT /api/admin/auth/profile
 * @access  Private (Admin)
 */
exports.updateProfile = asyncHandler(async (req, res) => {
    const allowedUpdates = ['firstName', 'lastName', 'phone', 'profilePicture'];
    const updates = {};

    allowedUpdates.forEach(field => {
        if (req.body[field]) {
            updates[field] = req.body[field];
        }
    });

    if (Object.keys(updates).length === 0) {
        return sendError(res, 400, 'No valid updates provided');
    }

    try {
        const admin = await Admin.findByIdAndUpdate(
            req.user._id,
            updates,
            { new: true, runValidators: true }
        );

        // Invalidate cache
        invalidateUserSession(admin._id, 'admin');

        sendSuccess(res, 200, 'Profile updated successfully', sanitizeUser(admin, 'admin'));
    } catch (error) {
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return sendError(res, 400, 'Validation failed', messages);
        }
        return sendError(res, 500, 'Failed to update profile', error);
    }
});

// ==================== PASSWORD MANAGEMENT ====================

/**
 * @desc    Change admin password
 * @route   PUT /api/admin/auth/change-password
 * @access  Private (Admin)
 */
exports.changePassword = asyncHandler(async (req, res) => {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    // Validation
    if (!currentPassword || !newPassword || !confirmPassword) {
        return sendError(res, 400, 'Please provide current password, new password, and confirmation');
    }

    if (newPassword !== confirmPassword) {
        return sendError(res, 400, 'New password and confirmation do not match');
    }

    if (newPassword.length < 8) {
        return sendError(res, 400, 'New password must be at least 8 characters');
    }

    try {
        const admin = await Admin.findById(req.user._id).select('+password');

        // Verify current password
        const isPasswordValid = await comparePassword(currentPassword, admin.password);
        if (!isPasswordValid) {
            return sendError(res, 401, 'Current password is incorrect');
        }

        // Update password (will be hashed by pre-save hook)
        admin.password = newPassword;
        await admin.save();

        sendSuccess(res, 200, 'Password changed successfully');
    } catch (error) {
        return sendError(res, 500, 'Failed to change password', error);
    }
});

// ==================== ACTIVITY TRACKING ====================

/**
 * @desc    Get admin recent activities
 * @route   GET /api/admin/auth/activities
 * @access  Private (Admin)
 */
exports.getRecentActivities = asyncHandler(async (req, res) => {
    try {
        const admin = await Admin.findById(req.user._id);

        // Get pagination params
        const limit = req.query.limit ? parseInt(req.query.limit) : 20;
        const page = req.query.page ? parseInt(req.query.page) : 1;

        const activities = admin.recentActivities
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
            .slice((page - 1) * limit, page * limit);

        const total = admin.recentActivities.length;

        sendSuccess(res, 200, 'Recent activities retrieved', {
            activities,
            pagination: {
                total,
                page,
                limit,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to retrieve activities', error);
    }
});

/**
 * @desc    Get login history
 * @route   GET /api/admin/auth/login-history
 * @access  Private (Admin)
 */
exports.getLoginHistory = asyncHandler(async (req, res) => {
    try {
        const admin = await Admin.findById(req.user._id);

        const limit = req.query.limit ? parseInt(req.query.limit) : 20;
        const history = admin.loginHistory
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
            .slice(0, limit);

        sendSuccess(res, 200, 'Login history retrieved', {
            loginHistory: history,
            lastLogin: admin.lastLogin
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to retrieve login history', error);
    }
});

// ==================== PERMISSIONS & ACCESS ====================

/**
 * @desc    Get admin permissions
 * @route   GET /api/admin/auth/permissions
 * @access  Private (Admin)
 */
exports.getPermissions = asyncHandler(async (req, res) => {
    try {
        const admin = await Admin.findById(req.user._id);

        sendSuccess(res, 200, 'Permissions retrieved', {
            adminLevel: admin.adminLevel,
            permissions: admin.permissions
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to retrieve permissions', error);
    }
});

/**
 * @desc    Update notification preferences  
 * @route   PUT /api/admin/auth/notifications
 * @access  Private (Admin)
 * 
 * Expected body (all optional):
 * {
 *   "email": true,
 *   "sms": true,
 *   "push": true,
 *   "systemAlerts": true,
 *   "userReports": true,
 *   "providerVerification": true,
 *   "paymentUpdates": true
 * }
 */
exports.updateNotifications = asyncHandler(async (req, res) => {
    const { email, sms, push, systemAlerts, userReports, providerVerification, paymentUpdates } = req.body;

    try {
        const updateData = {};

        // Build update object only with provided fields
        if (email !== undefined) updateData['notifications.email'] = email;
        if (sms !== undefined) updateData['notifications.sms'] = sms;
        if (push !== undefined) updateData['notifications.push'] = push;
        if (systemAlerts !== undefined) updateData['notifications.systemAlerts'] = systemAlerts;
        if (userReports !== undefined) updateData['notifications.userReports'] = userReports;
        if (providerVerification !== undefined) updateData['notifications.providerVerification'] = providerVerification;
        if (paymentUpdates !== undefined) updateData['notifications.paymentUpdates'] = paymentUpdates;

        const admin = await Admin.findByIdAndUpdate(
            req.user._id,
            updateData,
            { new: true, runValidators: true }
        );

        sendSuccess(res, 200, 'Notification preferences updated successfully', {
            notifications: admin.notifications
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to update notification preferences', error);
    }
});

// ==================== PASSWORD RESET ====================

/**
 * @desc    Request password reset
 * @route   POST /api/admin/auth/forgot-password
 * @access  Public
 * 
 * Expected body:
 * {
 *   "email": "admin@swiftdrive.com"
 * }
 */
exports.forgotPassword = asyncHandler(async (req, res) => {
    const { email } = req.body;

    if (!email) {
        return sendError(res, 400, 'Email is required');
    }

    try {
        const admin = await Admin.findOne({ email: email.toLowerCase() });

        if (!admin) {
            // For security, don't reveal if email exists
            return sendSuccess(res, 200, 'If the email exists in our system, you will receive a password reset link');
        }

        // Generate reset token
        const { resetToken } = generatePasswordResetToken(admin._id);

        // In production, send email here with reset link
        // For now, return the token (in real app, don't return token in response)
        sendSuccess(res, 200, 'Password reset instructions sent to email', {
            resetToken, // ⚠️ Remove in production - send via email only
            message: 'Check your email for password reset instructions',
            expiresIn: '1 hour'
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to process password reset request', error);
    }
});

/**
 * @desc    Reset password with token
 * @route   POST /api/admin/auth/reset-password
 * @access  Public
 * 
 * Expected body:
 * {
 *   "email": "admin@swiftdrive.com",
 *   "resetToken": "token_from_email",
 *   "newPassword": "newPassword123",
 *   "confirmPassword": "newPassword123"
 * }
 */
exports.resetPassword = asyncHandler(async (req, res) => {
    const { email, resetToken, newPassword, confirmPassword } = req.body;

    // Validation
    if (!email || !resetToken || !newPassword || !confirmPassword) {
        return sendError(res, 400, 'Email, reset token, and passwords are required');
    }

    if (newPassword !== confirmPassword) {
        return sendError(res, 400, 'Passwords do not match');
    }

    if (newPassword.length < 8) {
        return sendError(res, 400, 'Password must be at least 8 characters');
    }

    try {
        const admin = await Admin.findOne({ email: email.toLowerCase() });

        if (!admin) {
            return sendError(res, 400, 'Invalid email or reset token');
        }

        // Verify reset token
        const isValid = await verifyPasswordResetToken(admin._id, resetToken);
        if (!isValid) {
            return sendError(res, 400, 'Invalid or expired reset token');
        }

        // Hash and update password
        const hashedPassword = await hashPassword(newPassword);
        admin.password = hashedPassword;
        await admin.save();

        // Invalidate reset token
        invalidatePasswordResetToken(admin._id, resetToken);

        // Invalidate all sessions (force re-login)
        invalidateUserSession(admin._id, 'admin');

        sendSuccess(res, 200, 'Password reset successful. Please login with your new password');
    } catch (error) {
        return sendError(res, 500, 'Failed to reset password', error);
    }
});

/**
 * Check if admin has specific permission
 * @param {Object} admin - Admin document
 * @param {string} permission - Permission key
 * @returns {boolean} True if admin has permission
 */
exports.hasPermission = (admin, permission) => {
    // Super admin has all permissions
    if (admin.adminLevel === 'super_admin') {
        return true;
    }

    // Check specific permission
    return admin.permissions[permission] === true;
};

/**
 * Log admin activity
 * Internal method used by admin controllers
 * @param {string} adminId - Admin ID
 * @param {string} action - Action performed
 * @param {string} targetType - Type of entity (user, vehicle, etc.)
 * @param {string} targetId - ID of the entity
 * @param {string} description - Activity description
 */
exports.logActivity = async (adminId, action, targetType, targetId, description) => {
    try {
        await Admin.findByIdAndUpdate(
            adminId,
            {
                $push: {
                    recentActivities: {
                        action,
                        targetType,
                        targetId,
                        description,
                        timestamp: new Date()
                    }
                }
            },
            { new: true }
        );
    } catch (error) {
        console.warn('Failed to log admin activity:', error);
    }
};
