/**
 * CUSTOMER AUTHENTICATION CONTROLLER
 * 
 * Handles customer profile management with Firebase OAuth
 * 
 * Flow:
 * 1. Customer authenticates via Firebase (mobile app)
 * 2. Mobile app sends Firebase UID + basic info to backend
 * 3. Backend creates/updates customer profile
 * 4. Backend generates JWT for subsequent API calls
 * 5. Customer profile can be updated via dedicated endpoints
 */

const { User } = require('../models');
const { generateTokensByRole, getCachedUserSession, cacheUserSession } = require('../services/authService');
const {
    sendSuccess,
    sendError,
    sendAuthResponse,
    sanitizeUser,
    formatErrorDetail,
    asyncHandler
} = require('../services/responseService');

function normalizePhoneDigits(raw) {
    return String(raw ?? '').replace(/\D/g, '');
}

/** Legacy: synthetic phone when OAuth omitted phone (updates only). */
function normalizePhoneForCustomer(raw, firebaseUid) {
    const digits = normalizePhoneDigits(raw);
    if (digits.length >= 10 && digits.length <= 15) return digits;
    return User.syntheticPhoneFromFirebaseUid(firebaseUid);
}

function mergeAddressForCustomer(partial, existing = {}) {
    const ex = existing && typeof existing.toObject === 'function' ? existing.toObject() : { ...existing };
    const out = {
        street: ex.street,
        city: ex.city,
        state: ex.state,
        country: ex.country,
        zipCode: ex.zipCode
    };
    if (partial && typeof partial === 'object') {
        if (partial.street !== undefined) out.street = partial.street;
        if (partial.city !== undefined) out.city = partial.city;
        if (partial.state !== undefined) out.state = partial.state;
        if (partial.country !== undefined) out.country = partial.country;
        if (partial.zipCode !== undefined) out.zipCode = partial.zipCode;
    }
    if (!out.city || String(out.city).trim() === '') out.city = 'Unknown';
    if (!out.country || String(out.country).trim() === '') out.country = 'Unknown';
    return out;
}

// ==================== AUTH ENDPOINTS ====================

/**
 * @desc    Create or update customer profile (Firebase authenticated)
 * @route   POST /api/users/auth/register
 * @access  Public (Firebase authenticated)
 * 
 * Expected body:
 * {
 *   "firebaseUid": "firebase_user_id",
 *   "email": "customer@example.com",
 *   "firstName": "John",
 *   "lastName": "Doe",
 *   "phone": "1234567890",
 *   "dateOfBirth": "1990-01-01",
 *   "address": { "city": "Karachi", "country": "Pakistan" }
 * }
 */
exports.registerWithFirebase = asyncHandler(async (req, res) => {
    const {
        firebaseUid,
        email,
        firstName,
        lastName,
        phone,
        dateOfBirth,
        address,
        driverLicense,
        profilePicture,
        cnic
    } = req.body;

    // Validation
    if (!firebaseUid || !email || !firstName || !lastName) {
        return sendError(res, 400, 'Missing required fields: firebaseUid, email, firstName, lastName');
    }

    try {
        const emailNorm = String(email).trim().toLowerCase();

        // Prefer OAuth subject (firebaseUid); fall back to email so the same Google
        // account can re-link after UID changes or messy dev data (avoids E11000 on email).
        let user = await User.findOne({ firebaseUid });
        if (!user) {
            user = await User.findOne({ email: emailNorm });
            if (user) {
                user.firebaseUid = firebaseUid;
            }
        }

        let created = false;

        if (user) {
            // Update existing profile
            user.email = emailNorm;
            user.firstName = firstName || user.firstName;
            user.lastName = lastName || user.lastName;
            user.phone = normalizePhoneForCustomer(
                phone !== undefined && phone !== null ? phone : user.phone,
                user.firebaseUid
            );
            if (dateOfBirth) user.dateOfBirth = dateOfBirth;
            user.address = mergeAddressForCustomer(address || {}, user.address || {});
            if (driverLicense && typeof driverLicense === 'object') {
                const dl = user.driverLicense || {};
                if (driverLicense.number != null) dl.number = String(driverLicense.number).trim();
                if (driverLicense.expiryDate != null) dl.expiryDate = new Date(driverLicense.expiryDate);
                if (driverLicense.issuingCountry != null) {
                    dl.issuingCountry = String(driverLicense.issuingCountry).trim();
                }
                user.driverLicense = dl;
                user.markModified('driverLicense');
            }
            if (profilePicture !== undefined && profilePicture !== null && profilePicture !== '') {
                user.profilePicture = profilePicture;
            }
            if (cnic !== undefined) {
                const t = String(cnic ?? '').trim();
                user.cnic = t.length ? t : undefined;
            }

            await user.save();
        } else {
            const addrIn = address && typeof address === 'object' ? address : {};
            const dlIn = driverLicense && typeof driverLicense === 'object' ? driverLicense : {};
            const phoneDigits = normalizePhoneDigits(phone);
            const prospective = {
                firebaseUid,
                email: emailNorm,
                firstName,
                lastName,
                phone: phoneDigits,
                dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
                address: {
                    street: addrIn.street != null ? String(addrIn.street).trim() : '',
                    city: addrIn.city != null ? String(addrIn.city).trim() : '',
                    state: addrIn.state != null ? String(addrIn.state).trim() : undefined,
                    country: addrIn.country != null ? String(addrIn.country).trim() : '',
                    zipCode: addrIn.zipCode != null ? String(addrIn.zipCode).trim() : undefined
                },
                driverLicense: {
                    number: dlIn.number != null ? String(dlIn.number).trim() : '',
                    expiryDate: dlIn.expiryDate ? new Date(dlIn.expiryDate) : null,
                    issuingCountry: dlIn.issuingCountry != null ? String(dlIn.issuingCountry).trim() : '',
                    verified: false
                }
            };
            const missing = User.customerProfileMissingFields(prospective).filter(
                (m) => !String(m).startsWith('driverLicense')
            );
            if (missing.length) {
                return sendError(res, 400, 'Complete all required profile fields to create your account', {
                    code: 'REGISTER_INCOMPLETE',
                    missingProfileFields: missing
                });
            }

            const hasDl =
                (dlIn.number != null && String(dlIn.number).trim() !== '') ||
                dlIn.expiryDate ||
                (dlIn.issuingCountry != null && String(dlIn.issuingCountry).trim() !== '');
            const createPayload = {
                firebaseUid,
                email: emailNorm,
                firstName,
                lastName,
                phone: phoneDigits,
                dateOfBirth: prospective.dateOfBirth,
                address: prospective.address,
                profilePicture: profilePicture || null,
                isVerified: true
            };
            if (hasDl) {
                const dl = { verified: false };
                if (dlIn.number != null && String(dlIn.number).trim() !== '') {
                    dl.number = String(dlIn.number).trim();
                }
                if (dlIn.expiryDate) {
                    dl.expiryDate = new Date(dlIn.expiryDate);
                }
                if (dlIn.issuingCountry != null && String(dlIn.issuingCountry).trim() !== '') {
                    dl.issuingCountry = String(dlIn.issuingCountry).trim();
                }
                createPayload.driverLicense = dl;
            }
            const cnicTrim = cnic != null ? String(cnic).trim() : '';
            if (cnicTrim) {
                createPayload.cnic = cnicTrim;
            }

            user = await User.create(createPayload);
            created = true;
        }

        // Do not issue a JWT until the renter profile is complete (CREATE already
        // blocks above; UPDATE used to always mint a token, which let Google
        // OAuth minimal payloads straight into the app without the wizard).
        const missingAfterSave = User.customerProfileMissingFields(user).filter(
            (m) => !String(m).startsWith('driverLicense')
        );
        if (missingAfterSave.length) {
            return sendError(res, 400, 'Complete all required profile fields to create your account', {
                code: 'REGISTER_INCOMPLETE',
                missingProfileFields: missingAfterSave
            });
        }

        // Generate JWT token
        const token = generateTokensByRole.customer(String(user._id), user.firebaseUid);

        // Cache user session
        cacheUserSession(user._id, 'customer', sanitizeUser(user, 'customer'), 3600);

        // Send success response with token
        const sanitizedUser = sanitizeUser(user, 'customer');
        sendAuthResponse(
            res,
            created ? 201 : 200,
            created ? 'Profile created successfully' : 'Profile updated successfully',
            sanitizedUser,
            token
        );
    } catch (error) {
        console.error('[registerWithFirebase]', error?.name, error?.message);
        if (error.code === 11000 || error.code === '11000') {
            const kp = error.keyPattern && typeof error.keyPattern === 'object' ? error.keyPattern : {};
            const kv = error.keyValue && typeof error.keyValue === 'object' ? error.keyValue : {};
            const field = Object.keys(kp)[0] || Object.keys(kv)[0] || 'field';
            return sendError(res, 400, `${field} already exists`);
        }
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return sendError(res, 400, 'Validation failed', messages);
        }
        if (error.name === 'CastError') {
            return sendError(res, 400, 'Invalid field value', formatErrorDetail(error));
        }
        return sendError(res, 500, 'Profile creation failed', error);
    }
});

/**
 * @desc    Get current customer profile
 * @route   GET /api/users/profile
 * @access  Private (Customer)
 */
exports.getProfile = asyncHandler(async (req, res) => {
    try {
        const user = await User.findById(req.user._id);

        if (!user) {
            return sendError(res, 404, 'Customer profile not found');
        }

        sendSuccess(res, 200, 'Profile retrieved successfully', sanitizeUser(user, 'customer'));
    } catch (error) {
        sendError(res, 500, 'Failed to retrieve profile', error);
    }
});

/**
 * @desc    Update customer profile
 * @route   PUT /api/users/profile
 * @access  Private (Customer)
 */
exports.updateProfile = asyncHandler(async (req, res) => {
    const { firstName, lastName, phone, dateOfBirth, address, profilePicture, driverLicense, cnic } =
        req.body;

    try {
        let user = await User.findById(req.user._id || req.user.id);

        if (!user) {
            return sendError(res, 404, 'Customer profile not found');
        }

        if (firstName !== undefined && firstName !== null && String(firstName).trim() !== '') {
            user.firstName = String(firstName).trim();
        }
        if (lastName !== undefined && lastName !== null && String(lastName).trim() !== '') {
            user.lastName = String(lastName).trim();
        }
        if (phone !== undefined && phone !== null && String(phone).trim() !== '') {
            const digits = String(phone).replace(/\D/g, '');
            if (digits.length >= 10 && digits.length <= 15) {
                user.phone = digits;
            }
        }
        if (dateOfBirth !== undefined && dateOfBirth !== null && String(dateOfBirth).trim() !== '') {
            user.dateOfBirth = new Date(dateOfBirth);
        }
        if (address && typeof address === 'object') {
            const prev =
                user.address && typeof user.address.toObject === 'function'
                    ? user.address.toObject()
                    : { ...(user.address || {}) };
            user.address = { ...prev, ...address };
            user.markModified('address');
        }
        if (profilePicture !== undefined && profilePicture !== null && profilePicture !== '') {
            user.profilePicture = profilePicture;
        }
        if (driverLicense && typeof driverLicense === 'object') {
            const dl = user.driverLicense || {};
            if (driverLicense.number != null) dl.number = String(driverLicense.number).trim();
            if (driverLicense.expiryDate != null) dl.expiryDate = new Date(driverLicense.expiryDate);
            if (driverLicense.issuingCountry != null) {
                dl.issuingCountry = String(driverLicense.issuingCountry).trim();
            }
            user.driverLicense = dl;
            user.markModified('driverLicense');
        }
        if (cnic !== undefined) {
            const t = String(cnic ?? '').trim();
            user.cnic = t.length ? t : undefined;
        }

        await user.save();

        // Invalidate cache
        const { invalidateUserSession } = require('../services/authService');
        invalidateUserSession(user._id, 'customer');

        sendSuccess(res, 200, 'Profile updated successfully', {
            user: sanitizeUser(user, 'customer'),
        });
    } catch (error) {
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return sendError(res, 400, 'Validation failed', messages);
        }
        sendError(res, 500, 'Failed to update profile', error);
    }
});

/**
 * @desc    Update notification preferences
 * @route   PUT /api/users/notification-preferences
 * @access  Private (Customer)
 */
exports.updateNotifications = asyncHandler(async (req, res) => {
    const { email, sms, push } = req.body;

    try {
        const user = await User.findByIdAndUpdate(
            req.user._id,
            {
                notifications: {
                    email: email !== undefined ? email : req.user.notifications.email,
                    sms: sms !== undefined ? sms : req.user.notifications.sms,
                    push: push !== undefined ? push : req.user.notifications.push
                }
            },
            { new: true, runValidators: true }
        );

        sendSuccess(res, 200, 'Notification preferences updated', {
            notifications: user.notifications
        });
    } catch (error) {
        sendError(res, 500, 'Failed to update preferences', error);
    }
});

// ==================== DRIVER LICENSE ENDPOINTS ====================

/**
 * @desc    Add or update driver license
 * @route   POST /api/users/driver-license
 * @access  Private (Customer)
 */
exports.addDriverLicense = asyncHandler(async (req, res) => {
    const { number, expiryDate, issuingCountry } = req.body;

    if (!number || !expiryDate || !issuingCountry) {
        return sendError(res, 400, 'Missing required fields: number, expiryDate, issuingCountry');
    }

    try {
        const user = await User.findById(req.user._id);
        if (!user) {
            return sendError(res, 404, 'Customer profile not found');
        }
        user.driverLicense = {
            number: String(number).trim(),
            expiryDate: new Date(expiryDate),
            issuingCountry: String(issuingCountry).trim(),
            verified: false
        };
        user.markModified('driverLicense');
        await user.save();

        sendSuccess(res, 201, 'Driver license added successfully', {
            driverLicense: user.driverLicense,
            user: sanitizeUser(user, 'customer')
        });
    } catch (error) {
        sendError(res, 500, 'Failed to add driver license', error);
    }
});

/**
 * @desc    Get driver license info
 * @route   GET /api/users/driver-license
 * @access  Private (Customer)
 */
exports.getDriverLicense = asyncHandler(async (req, res) => {
    try {
        const user = await User.findById(req.user._id);

        if (!user || !user.driverLicense.number) {
            return sendError(res, 404, 'Driver license not found');
        }

        sendSuccess(res, 200, 'Driver license retrieved', {
            driverLicense: user.driverLicense
        });
    } catch (error) {
        sendError(res, 500, 'Failed to retrieve driver license', error);
    }
});

// ==================== PAYMENT METHODS ENDPOINTS ====================

/**
 * @desc    Add payment method
 * @route   POST /api/users/payment-methods
 * @access  Private (Customer)
 */
exports.addPaymentMethod = asyncHandler(async (req, res) => {
    const { type, last4Digits, isDefault } = req.body;

    if (!type || !last4Digits) {
        return sendError(res, 400, 'Missing required fields: type, last4Digits');
    }

    try {
        // If setting as default, remove default from others
        if (isDefault) {
            await User.findByIdAndUpdate(
                req.user._id,
                { $set: { 'savedPaymentMethods.$[].isDefault': false } }
            );
        }

        const user = await User.findByIdAndUpdate(
            req.user._id,
            {
                $push: {
                    savedPaymentMethods: {
                        id: `pm_${Date.now()}`,
                        type,
                        last4Digits,
                        isDefault: isDefault || false
                    }
                }
            },
            { new: true }
        );

        sendSuccess(res, 201, 'Payment method added', {
            paymentMethods: user.savedPaymentMethods
        });
    } catch (error) {
        sendError(res, 500, 'Failed to add payment method', error);
    }
});

/**
 * @desc    Get payment methods
 * @route   GET /api/users/payment-methods
 * @access  Private (Customer)
 */
exports.getPaymentMethods = asyncHandler(async (req, res) => {
    try {
        const user = await User.findById(req.user._id);

        sendSuccess(res, 200, 'Payment methods retrieved', {
            paymentMethods: user.savedPaymentMethods
        });
    } catch (error) {
        sendError(res, 500, 'Failed to retrieve payment methods', error);
    }
});

/**
 * @desc    Delete payment method
 * @route   DELETE /api/users/payment-methods/:methodId
 * @access  Private (Customer)
 */
exports.deletePaymentMethod = asyncHandler(async (req, res) => {
    try {
        const user = await User.findByIdAndUpdate(
            req.user._id,
            { $pull: { savedPaymentMethods: { id: req.params.methodId } } },
            { new: true }
        );

        sendSuccess(res, 200, 'Payment method deleted', {
            paymentMethods: user.savedPaymentMethods
        });
    } catch (error) {
        sendError(res, 500, 'Failed to delete payment method', error);
    }
});

// ==================== STATS & HISTORY ====================

/**
 * @desc    Get customer booking statistics
 * @route   GET /api/users/stats
 * @access  Private (Customer)
 */
exports.getBookingStats = asyncHandler(async (req, res) => {
    try {
        const user = await User.findById(req.user._id);

        sendSuccess(res, 200, 'Booking statistics retrieved', {
            stats: user.bookingStats,
            profileCompletion: user.profileCompletionPercentage
        });
    } catch (error) {
        sendError(res, 500, 'Failed to retrieve statistics', error);
    }
});

/**
 * @desc    Get user profile by Firebase UID
 * @route   GET /api/users/profile/:firebaseUid
 * @access  Public (for initial profile check)
 */
exports.getProfileByFirebaseUid = async (req, res) => {
    try {
        const { firebaseUid } = req.params;

        const user = await User.findOne({ firebaseUid })
            .select('-password')
            .populate({
                path: 'bookingHistory.bookingId',
                select: 'bookingNumber status startDate endDate pricing vehicle',
                populate: { path: 'vehicle', select: 'make model year images' }
            });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'Profile not found. Please create a profile first.'
            });
        }

        res.status(200).json({
            success: true,
            data: { user }
        });

    } catch (error) {
        console.error('Get Profile Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching profile',
            error: error.message
        });
    }
};

/**
 * @desc    Get current user profile (authenticated)
 * @route   GET /api/users/me
 * @access  Protected (requires JWT)
 */
exports.getMe = async (req, res) => {
    try {
        const user = await User.findById(req.user.id)
            .select('-password')
            .populate({
                path: 'bookingHistory.bookingId',
                select: 'bookingNumber status startDate endDate pricing vehicle owner',
                populate: [
                    { path: 'vehicle', select: 'make model year images category' },
                    { path: 'owner', select: 'firstName lastName businessName phone' }
                ]
            });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        const sanitized = sanitizeUser(user, 'customer');

        res.status(200).json({
            success: true,
            data: { user: sanitized }
        });

    } catch (error) {
        console.error('Get Me Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching user profile',
            error: error.message
        });
    }
};

/**
 * @desc    Add/Update driver's license
 * @route   PUT /api/users/driver-license
 * @access  Protected
 */
exports.updateDriverLicense = async (req, res) => {
    try {
        const { number, expiryDate, issuingCountry } = req.body;

        if (!number || !expiryDate || !issuingCountry) {
            return res.status(400).json({
                success: false,
                message: 'License number, expiry date, and issuing country are required'
            });
        }

        const user = await User.findByIdAndUpdate(
            req.user.id,
            {
                driverLicense: {
                    number,
                    expiryDate,
                    issuingCountry,
                    verified: false // Admin will verify later
                }
            },
            { new: true, runValidators: true }
        ).select('-password');

        res.status(200).json({
            success: true,
            message: 'Driver license updated successfully. Pending verification.',
            data: { user }
        });

    } catch (error) {
        console.error('Update Driver License Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating driver license',
            error: error.message
        });
    }
};

/**
 * @desc    Delete user account
 * @route   DELETE /api/users/account
 * @access  Protected
 */
exports.deleteAccount = async (req, res) => {
    try {
        const user = await User.findByIdAndUpdate(
            req.user.id,
            { isActive: false },
            { new: true }
        );

        res.status(200).json({
            success: true,
            message: 'Account deactivated successfully'
        });

    } catch (error) {
        console.error('Delete Account Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error deactivating account',
            error: error.message
        });
    }
};

/**
 * @desc    Get user statistics
 * @route   GET /api/users/statistics
 * @access  Protected
 */
exports.getUserStatistics = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);

        const history = user.bookingHistory || [];
        const stats = {
            totalBookings: history.length,
            completedBookings: history.filter(b => b.status === 'completed').length,
            activeBookings: history.filter(b => b.status === 'active').length,
            cancelledBookings: history.filter(b => b.status === 'cancelled').length,
            memberSince: user.createdAt,
            isDriverLicenseVerified: user.driverLicense?.verified || false
        };

        res.status(200).json({
            success: true,
            data: { stats }
        });

    } catch (error) {
        console.error('Get Statistics Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching statistics',
            error: error.message
        });
    }
};

/**
 * @desc    Update Firebase device token for push notifications
 * @route   PUT /api/users/device-token
 * @access  Protected
 * 
 * For Flutter app - stores FCM device token for push notifications
 * Should be called after user logs in on mobile app
 * 
 * Expected body:
 * {
 *   "deviceToken": "fcm_device_token_from_flutter"
 * }
 */
exports.updateDeviceToken = asyncHandler(async (req, res) => {
    const { deviceToken } = req.body;

    try {
        if (!deviceToken) {
            return sendError(res, 400, 'Device token is required');
        }

        const user = await User.findByIdAndUpdate(
            req.user._id,
            { deviceToken },
            { new: true }
        );

        sendSuccess(res, 200, 'Device token updated successfully', {
            message: 'Push notifications enabled'
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to update device token', error);
    }
});
