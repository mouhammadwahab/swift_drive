/**
 * DRIVER CONTROLLER (provider-managed)
 *
 * Showroom owners CRUD their pool of drivers from the client portal.
 * Drivers do NOT log in; they exist only as records owned by a ServiceProvider.
 * Customers see active drivers via the public marketplace endpoints (see
 * showroomPublic.controller.js) and rate them after a chauffeur trip.
 */

const mongoose = require('mongoose');
const { Driver, DriverReview, Booking } = require('../models');
const { driverPublicApprovedMatch } = require('../utils/driverApproval');
const { sendSuccess, sendError, asyncHandler } = require('../services/responseService');
const {
    uploadProfileImage,
    deleteImage,
    extractPublicId
} = require('../config/cloudinary');

const ALLOWED_STATUSES = ['active', 'inactive', 'archived'];
const APPROVAL_STATUSES = ['pending', 'approved', 'rejected'];

function ensureOwnedDriver(driverId, ownerId) {
    if (!mongoose.Types.ObjectId.isValid(driverId)) return null;
    return Driver.findOne({ _id: driverId, owner: ownerId });
}

function parseLanguages(raw) {
    if (raw == null) return undefined;
    if (Array.isArray(raw)) {
        return raw
            .map((s) => (typeof s === 'string' ? s.trim() : ''))
            .filter((s) => s.length > 0);
    }
    if (typeof raw === 'string') {
        return raw
            .split(',')
            .map((s) => s.trim())
            .filter((s) => s.length > 0);
    }
    return [];
}

function parseNumber(raw) {
    if (raw == null || raw === '') return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
}

function parseDate(raw) {
    if (!raw) return undefined;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? undefined : d;
}

/**
 * @desc    List drivers belonging to the authenticated service provider.
 * @route   GET /api/service-providers/drivers
 */
exports.listMyDrivers = asyncHandler(async (req, res) => {
    const ownerId = req.serviceProvider._id;
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const andParts = [{ owner: ownerId }];

    if (status && ALLOWED_STATUSES.includes(status)) {
        andParts.push({ status });
    } else {
        andParts.push({ status: { $ne: 'archived' } });
    }

    const ap = typeof req.query.approvalStatus === 'string' ? req.query.approvalStatus.trim() : '';
    if (ap === 'approved') {
        andParts.push(driverPublicApprovedMatch());
    } else if (ap && APPROVAL_STATUSES.includes(ap)) {
        andParts.push({ approvalStatus: ap });
    }

    if (q) {
        const re = new RegExp(q.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'), 'i');
        andParts.push({
            $or: [
                { firstName: re },
                { lastName: re },
                { phone: re },
                { licenseNumber: re }
            ]
        });
    }

    const filter = { $and: andParts };

    const [drivers, total] = await Promise.all([
        Driver.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        Driver.countDocuments(filter)
    ]);

    return sendSuccess(res, 200, 'Drivers retrieved successfully', {
        drivers,
        pagination: {
            currentPage: page,
            totalPages: Math.ceil(total / limit) || 1,
            totalItems: total,
            itemsPerPage: limit
        }
    });
});

/**
 * @desc    Create a new driver under the authenticated service provider.
 * @route   POST /api/service-providers/drivers
 */
exports.createDriver = asyncHandler(async (req, res) => {
    const ownerId = req.serviceProvider._id;
    const {
        firstName,
        lastName,
        phone,
        email,
        licenseNumber,
        licenseExpiry,
        bio,
        experienceYears,
        dailyRate,
        languages,
        status
    } = req.body || {};

    if (!firstName || !String(firstName).trim()) {
        return sendError(res, 400, 'First name is required');
    }
    if (!phone || !String(phone).trim()) {
        return sendError(res, 400, 'Phone is required');
    }
    if (!licenseNumber || !String(licenseNumber).trim()) {
        return sendError(res, 400, 'License number is required');
    }

    const driver = new Driver({
        owner: ownerId,
        firstName: String(firstName).trim(),
        lastName: lastName ? String(lastName).trim() : '',
        phone: String(phone).trim(),
        email: email ? String(email).trim() : undefined,
        licenseNumber: String(licenseNumber).trim(),
        licenseExpiry: parseDate(licenseExpiry),
        bio: bio ? String(bio).trim() : '',
        experienceYears: parseNumber(experienceYears) ?? 0,
        dailyRate: parseNumber(dailyRate),
        languages: parseLanguages(languages) ?? [],
        status: ALLOWED_STATUSES.includes(status) ? status : 'active',
        approvalStatus: 'pending'
    });

    if (req.file && req.file.buffer) {
        try {
            const result = await uploadProfileImage(req.file.buffer, 'driver-photo', String(driver._id));
            driver.photo = { url: result.url, publicId: result.publicId };
        } catch (uploadErr) {
            return sendError(res, 500, 'Failed to upload driver photo', uploadErr);
        }
    }

    await driver.save();
    return sendSuccess(res, 201, 'Driver created successfully', { driver });
});

/**
 * @desc    Get a single owned driver by id.
 * @route   GET /api/service-providers/drivers/:id
 */
exports.getDriver = asyncHandler(async (req, res) => {
    const ownerId = req.serviceProvider._id;
    const driver = await ensureOwnedDriver(req.params.id, ownerId);
    if (!driver) return sendError(res, 404, 'Driver not found');
    return sendSuccess(res, 200, 'Driver retrieved successfully', { driver });
});

/**
 * @desc    Update a driver. Multipart accepted to optionally replace the photo.
 * @route   PUT /api/service-providers/drivers/:id
 */
exports.updateDriver = asyncHandler(async (req, res) => {
    const ownerId = req.serviceProvider._id;
    const driver = await ensureOwnedDriver(req.params.id, ownerId);
    if (!driver) return sendError(res, 404, 'Driver not found');

    const body = req.body || {};
    const setIfDefined = (key, value) => {
        if (value !== undefined) driver[key] = value;
    };

    if (typeof body.firstName === 'string' && body.firstName.trim()) {
        driver.firstName = body.firstName.trim();
    }
    if (typeof body.lastName === 'string') {
        driver.lastName = body.lastName.trim();
    }
    if (typeof body.phone === 'string' && body.phone.trim()) {
        driver.phone = body.phone.trim();
    }
    if (typeof body.email === 'string') {
        driver.email = body.email.trim() || undefined;
    }
    if (typeof body.licenseNumber === 'string' && body.licenseNumber.trim()) {
        driver.licenseNumber = body.licenseNumber.trim();
    }
    if (body.licenseExpiry !== undefined) {
        driver.licenseExpiry = parseDate(body.licenseExpiry);
    }
    if (typeof body.bio === 'string') {
        driver.bio = body.bio.trim();
    }
    setIfDefined('experienceYears', parseNumber(body.experienceYears));
    setIfDefined('dailyRate', parseNumber(body.dailyRate));
    if (body.languages !== undefined) {
        driver.languages = parseLanguages(body.languages) ?? [];
    }
    if (typeof body.status === 'string' && ALLOWED_STATUSES.includes(body.status)) {
        driver.status = body.status;
    }

    if (req.file && req.file.buffer) {
        const oldPublicId = driver.photo?.publicId || extractPublicId(driver.photo?.url);
        try {
            const result = await uploadProfileImage(req.file.buffer, 'driver-photo', String(driver._id));
            driver.photo = { url: result.url, publicId: result.publicId };
            if (oldPublicId && oldPublicId !== result.publicId) {
                deleteImage(oldPublicId).catch((e) =>
                    console.warn('Failed to delete previous driver photo:', e?.message || e)
                );
            }
        } catch (uploadErr) {
            return sendError(res, 500, 'Failed to upload driver photo', uploadErr);
        }
    }

    // Same rule as vehicles: any profile edit clears moderation and needs admin approval again.
    driver.approvalStatus = 'pending';
    driver.approvedBy = null;
    driver.approvedAt = null;
    driver.rejectionReason = null;

    await driver.save();
    return sendSuccess(res, 200, 'Driver updated successfully', { driver });
});

/**
 * @desc    Toggle a driver's status (active / inactive / archived).
 * @route   PATCH /api/service-providers/drivers/:id/status
 */
exports.setDriverStatus = asyncHandler(async (req, res) => {
    const ownerId = req.serviceProvider._id;
    const { status } = req.body || {};
    if (!ALLOWED_STATUSES.includes(status)) {
        return sendError(res, 400, `Invalid status. Use one of: ${ALLOWED_STATUSES.join(', ')}`);
    }
    const driver = await ensureOwnedDriver(req.params.id, ownerId);
    if (!driver) return sendError(res, 404, 'Driver not found');
    driver.status = status;
    await driver.save();
    return sendSuccess(res, 200, 'Driver status updated', { driver });
});

/**
 * @desc    Soft-delete a driver (sets status to 'archived'). Existing bookings keep
 *          their assignedDriver ref so historical data stays intact.
 * @route   DELETE /api/service-providers/drivers/:id
 */
exports.deleteDriver = asyncHandler(async (req, res) => {
    const ownerId = req.serviceProvider._id;
    const driver = await ensureOwnedDriver(req.params.id, ownerId);
    if (!driver) return sendError(res, 404, 'Driver not found');

    const overlapping = await Booking.exists({
        assignedDriver: driver._id,
        status: { $in: ['confirmed', 'active'] }
    });
    if (overlapping) {
        return sendError(
            res,
            409,
            'Driver is currently assigned to an active or confirmed booking. Reassign or complete it first.'
        );
    }

    driver.status = 'archived';
    await driver.save();
    return sendSuccess(res, 200, 'Driver archived', { driver });
});

/**
 * @desc    Reviews for one of my drivers.
 * @route   GET /api/service-providers/drivers/:id/reviews
 */
exports.listDriverReviews = asyncHandler(async (req, res) => {
    const ownerId = req.serviceProvider._id;
    const driver = await ensureOwnedDriver(req.params.id, ownerId);
    if (!driver) return sendError(res, 404, 'Driver not found');

    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const reviews = await DriverReview.find({ driver: driver._id, status: 'published' })
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate('customer', 'firstName lastName profilePicture')
        .lean();

    return sendSuccess(res, 200, 'Driver reviews retrieved', {
        reviews,
        rating: driver.rating
    });
});
