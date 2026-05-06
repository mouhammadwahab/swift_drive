/**
 * SERVICE PROVIDER AUTHENTICATION CONTROLLER
 * 
 * Handles service provider (marketplace owner) authentication
 * 
 * Authentication Method: Email/Password (no OAuth)
 * 
 * Flow:
 * 1. Service provider signs up with business details
 * 2. Account created with pending verification status
 * 3. Admin verifies business documents
 * 4. After verification, provider can login and manage vehicles
 * 5. Provider must accept terms and conditions
 */

const { ServiceProvider } = require('../models');
const { 
    generateTokensByRole, 
    comparePassword, 
    cacheUserSession,
    invalidateUserSession,
    generatePasswordResetToken,
    verifyPasswordResetToken,
    invalidatePasswordResetToken,
    hashPassword
} = require('../services/authService');
const { 
    sendSuccess, 
    sendError, 
    sendAuthResponse, 
    sanitizeUser, 
    asyncHandler 
} = require('../services/responseService');


// ==================== REGISTRATION ====================

/**
 * @desc    Register service provider (marketplace owner)
 * @route   POST /api/service-providers/auth/register
 * @access  Public
 */
exports.register = asyncHandler(async (req, res) => {
    const {
        companyName,
        businessType,
        ownerName,
        email,
        password,
        phone,
        businessAddress,
        registration
    } = req.body;

    // Validation
    const requiredFields = ['companyName', 'businessType', 'ownerName', 'email', 'password', 'phone', 'businessAddress', 'registration'];
    const missingFields = requiredFields.filter(field => !req.body[field]);

    if (missingFields.length > 0) {
        return sendError(res, 400, `Missing required fields: ${missingFields.join(', ')}`);
    }

    try {
        // Check if email already exists
        const existingProvider = await ServiceProvider.findOne({ email: email.toLowerCase() });
        if (existingProvider) {
            return sendError(res, 409, 'Service provider with this email already exists');
        }

        // Check if business license already registered
        if (registration.businessLicenseNumber) {
            const existingLicense = await ServiceProvider.findOne({
                'registration.businessLicenseNumber': registration.businessLicenseNumber
            });
            if (existingLicense) {
                return sendError(res, 409, 'Business license number already registered');
            }
        }

        // Create service provider
        const provider = await ServiceProvider.create({
            companyName,
            businessType,
            ownerName,
            email: email.toLowerCase(),
            password,
            phone,
            businessAddress,
            registration,
            verification: {
                status: 'pending',
                submittedAt: new Date()
            },
            marketplace: {
                badges: ['new'],
                joinedDate: new Date()
            },
            status: {
                isActive: true,
                isSuspended: false
            }
        });

        // Generate JWT token
        const token = generateTokensByRole.service_provider(provider._id);

        // Send success response
        sendAuthResponse(
            res,
            201,
            'Service provider registered successfully. Your account is pending verification by admin.',
            {
                id: provider._id,
                companyName: provider.companyName,
                email: provider.email,
                businessType: provider.businessType,
                verificationStatus: provider.verification.status,
                message: 'Please wait for admin verification before listing vehicles'
            },
            token
        );
    } catch (error) {
        if (error.code === 11000) {
            const field = Object.keys(error.keyPattern)[0];
            return sendError(res, 409, `${field} already exists`);
        }
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return sendError(res, 400, 'Validation failed', messages);
        }
        return sendError(res, 500, 'Registration failed', error);
    }
});

// ==================== LOGIN ====================

/**
 * @desc    Login service provider
 * @route   POST /api/service-providers/auth/login
 * @access  Public
 */
exports.login = asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    // Validation
    if (!email || !password) {
        return sendError(res, 400, 'Please provide email and password');
    }

    try {
        // Find provider with password selected
        const provider = await ServiceProvider.findOne({ email: email.toLowerCase() }).select('+password');

        if (!provider) {
            return sendError(res, 401, 'Invalid email or password');
        }

        // Verify password
        const isPasswordValid = await comparePassword(password, provider.password);
        if (!isPasswordValid) {
            return sendError(res, 401, 'Invalid email or password');
        }

        // Check if account is active
        if (!provider.status.isActive) {
            return sendError(res, 403, 'Your account has been deactivated. Please contact support.');
        }

        // Check if account is suspended
        if (provider.status.isSuspended) {
            return sendError(res, 403, 'Your account has been suspended', {
                reason: provider.status.suspensionReason,
                suspendedAt: provider.status.suspendedAt
            });
        }

        // Check if verified (optional check based on your flow)
        if (provider.verification.status === 'rejected') {
            return sendError(res, 403, 'Your account verification was rejected', {
                reason: provider.verification.rejectionReason
            });
        }

        // Update login info
        provider.addLoginEntry(req.ip, req.get('user-agent'));
        await provider.save();

        // Generate JWT token
        const token = generateTokensByRole.service_provider(provider._id);

        // Cache session
        cacheUserSession(provider._id, 'service_provider', sanitizeUser(provider, 'service_provider'), 3600);

        // Send success response
        sendAuthResponse(
            res,
            200,
            'Login successful',
            {
                ...sanitizeUser(provider, 'service_provider'),
                verificationStatus: provider.verification.status
            },
            token
        );
    } catch (error) {
        return sendError(res, 500, 'Login failed', error);
    }
});

// ==================== PROFILE MANAGEMENT ====================

/**
 * @desc    Get service provider profile
 * @route   GET /api/service-providers/profile
 * @access  Private (ServiceProvider)
 */
exports.getProfile = asyncHandler(async (req, res) => {
    try {
        const provider = await ServiceProvider.findById(req.user._id);

        if (!provider) {
            return sendError(res, 404, 'Service provider profile not found');
        }

        sendSuccess(res, 200, 'Profile retrieved successfully', sanitizeUser(provider, 'service_provider'));
    } catch (error) {
        return sendError(res, 500, 'Failed to retrieve profile', error);
    }
});

/**
 * @desc    Update service provider profile
 * @route   PUT /api/service-providers/profile
 * @access  Private (ServiceProvider)
 */
exports.updateProfile = asyncHandler(async (req, res) => {
    const allowedUpdates = [
        'companyName',
        'businessType',
        'phone',
        'businessAddress',
        'serviceAreas',
        'businessHours',
        'services',
        'profile',
        'pricing',
        'notifications'
    ];

    const updates = {};
    allowedUpdates.forEach(field => {
        if (req.body[field]) {
            updates[field] = req.body[field];
        }
    });

    try {
        const provider = await ServiceProvider.findByIdAndUpdate(
            req.user._id,
            updates,
            { new: true, runValidators: true }
        );

        // Invalidate cache
        invalidateUserSession(provider._id, 'service_provider');

        sendSuccess(res, 200, 'Profile updated successfully', sanitizeUser(provider, 'service_provider'));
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
 * @desc    Change password
 * @route   PUT /api/service-providers/auth/change-password
 * @access  Private (ServiceProvider)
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
        const provider = await ServiceProvider.findById(req.user._id).select('+password');

        // Verify current password
        const isPasswordValid = await comparePassword(currentPassword, provider.password);
        if (!isPasswordValid) {
            return sendError(res, 401, 'Current password is incorrect');
        }

        // Update password (will be hashed by pre-save hook)
        provider.password = newPassword;
        await provider.save();

        sendSuccess(res, 200, 'Password changed successfully');
    } catch (error) {
        return sendError(res, 500, 'Failed to change password', error);
    }
});

// ==================== BUSINESS METRICS ====================

/**
 * @desc    Get service provider statistics/dashboard
 * @route   GET /api/service-providers/stats
 * @access  Private (ServiceProvider)
 */
exports.getStatistics = asyncHandler(async (req, res) => {
    try {
        const provider = await ServiceProvider.findById(req.user._id);

        if (!provider) {
            return sendError(res, 404, 'Service provider not found');
        }

        sendSuccess(res, 200, 'Statistics retrieved successfully', {
            statistics: provider.statistics,
            rating: provider.rating,
            fleet: {
                totalVehicles: provider.fleet.totalVehicles,
                activeVehicles: provider.fleet.activeVehicles
            },
            financial: {
                totalEarnings: provider.financial.totalEarnings,
                pendingPayouts: provider.financial.pendingPayouts
            },
            verificationStatus: provider.verification.status,
            isVerifiedAndActive: provider.isVerifiedAndActive()
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to retrieve statistics', error);
    }
});

// ==================== AGREEMENTS ====================

/**
 * @desc    Accept terms and conditions
 * @route   POST /api/service-providers/agree-terms
 * @access  Private (ServiceProvider)
 */
exports.acceptTerms = asyncHandler(async (req, res) => {
    try {
        const provider = await ServiceProvider.findByIdAndUpdate(
            req.user._id,
            {
                'agreement.status': 'signed',
                'agreement.signedAt': new Date(),
                'agreement.signerIp': req.ip,
                'agreement.version': process.env.TERMS_VERSION || '1.0'
            },
            { new: true }
        );

        sendSuccess(res, 200, 'Terms and conditions accepted', {
            agreementStatus: provider.agreement.status
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to accept terms', error);
    }
});

/**
 * @desc    Get agreement status
 * @route   GET /api/service-providers/agreement-status
 * @access  Private (ServiceProvider)
 */
exports.getAgreementStatus = asyncHandler(async (req, res) => {
    try {
        const provider = await ServiceProvider.findById(req.user._id);

        sendSuccess(res, 200, 'Agreement status retrieved', {
            status: provider.agreement.status,
            signedAt: provider.agreement.signedAt
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to retrieve agreement status', error);
    }
});

/**
 * @desc    Update notification preferences
 * @route   PUT /api/service-providers/notifications
 * @access  Private (ServiceProvider)
 * 
 * Expected body (all optional):
 * {
 *   "email": true,
 *   "sms": true,
 *   "push": true,
 *   "newBookings": true,
 *   "damageAlerts": true,
 *   "paymentUpdates": true,
 *   "reviewAlerts": true
 * }
 */
exports.updateNotifications = asyncHandler(async (req, res) => {
    const { email, sms, push, newBookings, damageAlerts, paymentUpdates, reviewAlerts } = req.body;

    try {
        const updateData = {};

        // Build update object only with provided fields
        if (email !== undefined) updateData['notifications.email'] = email;
        if (sms !== undefined) updateData['notifications.sms'] = sms;
        if (push !== undefined) updateData['notifications.push'] = push;
        if (newBookings !== undefined) updateData['notifications.newBookings'] = newBookings;
        if (damageAlerts !== undefined) updateData['notifications.damageAlerts'] = damageAlerts;
        if (paymentUpdates !== undefined) updateData['notifications.paymentUpdates'] = paymentUpdates;
        if (reviewAlerts !== undefined) updateData['notifications.reviewAlerts'] = reviewAlerts;

        const provider = await ServiceProvider.findByIdAndUpdate(
            req.user._id,
            updateData,
            { new: true, runValidators: true }
        );

        sendSuccess(res, 200, 'Notification preferences updated successfully', {
            notifications: provider.notifications
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to update notification preferences', error);
    }
});

// ==================== PASSWORD RESET ====================

/**
 * @desc    Request password reset
 * @route   POST /api/service-providers/auth/forgot-password
 * @access  Public
 * 
 * Expected body:
 * {
 *   "email": "provider@example.com"
 * }
 * 
 * Response includes resetToken which should be sent in reset-password request
 */
exports.forgotPassword = asyncHandler(async (req, res) => {
    const { email } = req.body;

    if (!email) {
        return sendError(res, 400, 'Email is required');
    }

    try {
        const provider = await ServiceProvider.findOne({ email: email.toLowerCase() });

        if (!provider) {
            // For security, don't reveal if email exists
            return sendSuccess(res, 200, 'If the email exists in our system, you will receive a password reset link');
        }

        // Generate reset token
        const { resetToken } = generatePasswordResetToken(provider._id);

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
 * @route   POST /api/service-providers/auth/reset-password
 * @access  Public
 * 
 * Expected body:
 * {
 *   "email": "provider@example.com",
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
        const provider = await ServiceProvider.findOne({ email: email.toLowerCase() });

        if (!provider) {
            return sendError(res, 400, 'Invalid email or reset token');
        }

        // Verify reset token
        const isValid = await verifyPasswordResetToken(provider._id, resetToken);
        if (!isValid) {
            return sendError(res, 400, 'Invalid or expired reset token');
        }

        // Hash and update password
        const hashedPassword = await hashPassword(newPassword);
        provider.password = hashedPassword;
        await provider.save();

        // Invalidate reset token
        invalidatePasswordResetToken(provider._id, resetToken);

        // Invalidate all sessions (force re-login)
        invalidateUserSession(provider._id, 'service_provider');

        sendSuccess(res, 200, 'Password reset successful. Please login with your new password');
    } catch (error) {
        return sendError(res, 500, 'Failed to reset password', error);
    }
});
