/**
 * SHOWROOM PUBLIC CONTROLLER
 *
 * Customer-side endpoints for browsing a showroom (service provider):
 *   - Available drivers (filtered by date range so the picker hides anyone
 *     already booked on overlapping chauffeur trips).
 *   - Aggregate analytics (rides, ratings, top drivers).
 *   - Recent provider reviews.
 *
 * No auth: identical to the existing marketplace endpoints.
 */

const mongoose = require('mongoose');
const {
    Booking,
    Driver,
    ProviderReview,
    ServiceProvider
} = require('../models');
const { sendSuccess, sendError, asyncHandler } = require('../services/responseService');
const { driverPublicApprovedMatch } = require('../utils/driverApproval');

function toObjectId(value) {
    if (!value) return null;
    if (value instanceof mongoose.Types.ObjectId) return value;
    if (typeof value !== 'string' || !mongoose.Types.ObjectId.isValid(value)) return null;
    return new mongoose.Types.ObjectId(value);
}

function parseDateOrNull(raw) {
    if (!raw) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * @desc    Active drivers for a showroom, optionally filtered by availability for
 *          a date range (excludes drivers booked on overlapping chauffeur trips).
 * @route   GET /api/marketplace/showrooms/:ownerId/drivers
 */
exports.listShowroomDrivers = asyncHandler(async (req, res) => {
    const ownerId = toObjectId(req.params.ownerId);
    if (!ownerId) return sendError(res, 400, 'Invalid showroom id');

    const start = parseDateOrNull(req.query.startDate);
    const end = parseDateOrNull(req.query.endDate);

    const drivers = await Driver.find({
        owner: ownerId,
        status: 'active',
        ...driverPublicApprovedMatch()
    })
        .sort({ 'rating.average': -1, createdAt: -1 })
        .lean();

    let unavailableIds = new Set();
    if (start && end && end > start) {
        const overlap = await Booking.find({
            owner: ownerId,
            assignedDriver: { $ne: null },
            status: { $in: ['confirmed', 'active'] },
            startDate: { $lt: end },
            endDate: { $gt: start }
        })
            .select('assignedDriver')
            .lean();
        unavailableIds = new Set(overlap.map((b) => String(b.assignedDriver)));
    }

    const enriched = drivers.map((d) => ({
        ...d,
        available: !unavailableIds.has(String(d._id))
    }));

    return sendSuccess(res, 200, 'Showroom drivers retrieved', {
        drivers: enriched,
        range: start && end ? { startDate: start, endDate: end } : null
    });
});

/**
 * @desc    Public showroom analytics (rides, ratings, top drivers).
 * @route   GET /api/marketplace/showrooms/:ownerId/analytics
 */
exports.getShowroomAnalytics = asyncHandler(async (req, res) => {
    const ownerId = toObjectId(req.params.ownerId);
    if (!ownerId) return sendError(res, 400, 'Invalid showroom id');

    const provider = await ServiceProvider.findById(ownerId)
        .select('companyName rating')
        .lean();
    if (!provider) return sendError(res, 404, 'Showroom not found');

    const [bookingFacet] = await Booking.aggregate([
        { $match: { owner: ownerId } },
        {
            $facet: {
                total: [{ $count: 'count' }],
                completed: [
                    { $match: { status: 'completed' } },
                    { $count: 'count' }
                ],
                active: [
                    { $match: { status: { $in: ['confirmed', 'active'] } } },
                    { $count: 'count' }
                ],
                byRentalType: [
                    {
                        $group: {
                            _id: '$rentalType',
                            count: { $sum: 1 }
                        }
                    }
                ]
            }
        }
    ]);

    const totalBookings = bookingFacet?.total?.[0]?.count || 0;
    const completedBookings = bookingFacet?.completed?.[0]?.count || 0;
    const activeBookings = bookingFacet?.active?.[0]?.count || 0;
    const byType = (bookingFacet?.byRentalType || []).reduce((acc, row) => {
        if (row && row._id) acc[row._id] = row.count;
        return acc;
    }, {});

    const reviewsCount = await ProviderReview.countDocuments({
        serviceProvider: ownerId,
        status: 'published'
    });

    const topDrivers = await Driver.find({
        owner: ownerId,
        status: 'active',
        ...driverPublicApprovedMatch()
    })
        .sort({ 'rating.average': -1, 'rating.count': -1, createdAt: -1 })
        .limit(5)
        .select('firstName lastName photo rating experienceYears languages dailyRate')
        .lean();

    return sendSuccess(res, 200, 'Showroom analytics retrieved', {
        provider: {
            id: provider._id,
            companyName: provider.companyName,
            rating: provider.rating
        },
        bookings: {
            total: totalBookings,
            completed: completedBookings,
            active: activeBookings,
            chauffeur: byType.chauffeur || 0,
            selfDrive: byType.self || 0
        },
        reviewsCount,
        topDrivers
    });
});

/**
 * @desc    Recent reviews for a showroom.
 * @route   GET /api/marketplace/showrooms/:ownerId/reviews
 */
exports.listShowroomReviews = asyncHandler(async (req, res) => {
    const ownerId = toObjectId(req.params.ownerId);
    if (!ownerId) return sendError(res, 400, 'Invalid showroom id');

    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));

    const reviews = await ProviderReview.find({
        serviceProvider: ownerId,
        status: 'published'
    })
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate('customer', 'firstName lastName profilePicture')
        .lean();

    return sendSuccess(res, 200, 'Showroom reviews retrieved', { reviews });
});
