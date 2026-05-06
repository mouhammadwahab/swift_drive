const { Vehicle, ServiceProvider, Review } = require('../models');
const { sendSuccess, sendError, asyncHandler } = require('../services/responseService');

const OWNER_MATCH = {
    'verification.status': 'verified',
    'status.isSuspended': { $ne: true },
    'status.isActive': true
};

function baseMarketplaceQuery(extra = {}) {
    return {
        approvalStatus: 'approved',
        isActive: true,
        'availability.status': 'available',
        ...extra
    };
}

/**
 * @desc    Public marketplace vehicle list (verified showrooms, approved vehicles)
 * @route   GET /api/marketplace/vehicles
 * @access  Public
 */
exports.getMarketplaceVehicles = asyncHandler(async (req, res) => {
    try {
        const page = parseInt(req.query.page, 10) || 1;
        const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
        const skip = (page - 1) * limit;

        const ownerIds = await ServiceProvider.find(OWNER_MATCH).distinct('_id');

        if (!ownerIds.length) {
            return sendSuccess(res, 200, 'Vehicles retrieved successfully', {
                vehicles: [],
                pagination: {
                    currentPage: page,
                    totalPages: 0,
                    totalItems: 0,
                    itemsPerPage: limit,
                    hasNextPage: false,
                    hasPrevPage: false
                }
            });
        }

        const query = baseMarketplaceQuery({ owner: { $in: ownerIds } });

        if (req.query.category) {
            query.category = String(req.query.category).toLowerCase();
        }
        if (req.query.minPrice || req.query.maxPrice) {
            query['pricing.perDay'] = {};
            if (req.query.minPrice) {
                query['pricing.perDay'].$gte = parseFloat(req.query.minPrice);
            }
            if (req.query.maxPrice) {
                query['pricing.perDay'].$lte = parseFloat(req.query.maxPrice);
            }
        }
        if (req.query.search) {
            const s = new RegExp(req.query.search, 'i');
            query.$or = [
                { make: s },
                { model: s },
                { registrationNumber: s },
                { 'location.city': s }
            ];
        }
        if (req.query.acceptsDriver !== undefined && req.query.acceptsDriver !== '') {
            const want = req.query.acceptsDriver === 'true' || req.query.acceptsDriver === true;
            query.acceptsDriver = want;
        }

        let sortOptions = { createdAt: -1 };
        if (req.query.sortBy) {
            const sortField = req.query.sortBy;
            const sortOrder = req.query.sortOrder === 'desc' ? -1 : 1;
            sortOptions = { [sortField]: sortOrder };
        }

        const [vehicles, totalItems] = await Promise.all([
            Vehicle.find(query)
                .populate({
                    path: 'owner',
                    match: OWNER_MATCH,
                    select: 'companyName ownerName email businessAddress profile phone'
                })
                .sort(sortOptions)
                .skip(skip)
                .limit(limit)
                .select('-__v')
                .lean(),
            Vehicle.countDocuments(query)
        ]);

        const visible = vehicles.filter((v) => v.owner);

        const totalPages = Math.ceil(totalItems / limit);

        sendSuccess(res, 200, 'Vehicles retrieved successfully', {
            vehicles: visible,
            pagination: {
                currentPage: page,
                totalPages,
                totalItems,
                itemsPerPage: limit,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1
            }
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to get vehicles', error);
    }
});

/**
 * @desc    Single marketplace vehicle
 * @route   GET /api/marketplace/vehicles/:id
 * @access  Public
 */
exports.getMarketplaceVehicleById = asyncHandler(async (req, res) => {
    try {
        const ownerIds = await ServiceProvider.find(OWNER_MATCH).distinct('_id');

        const vehicle = await Vehicle.findOne({
            _id: req.params.id,
            ...baseMarketplaceQuery({ owner: { $in: ownerIds } })
        })
            .populate({
                path: 'owner',
                match: OWNER_MATCH,
                select: 'companyName ownerName email businessAddress profile phone'
            })
            .select('-__v')
            .lean();

        if (!vehicle || !vehicle.owner) {
            return sendError(res, 404, 'Vehicle not found');
        }

        sendSuccess(res, 200, 'Vehicle retrieved successfully', { vehicle });
    } catch (error) {
        return sendError(res, 500, 'Failed to get vehicle', error);
    }
});

/**
 * @desc    Public vehicle reviews (real, persisted)
 * @route   GET /api/marketplace/vehicles/:id/reviews
 * @access  Public
 */
exports.getMarketplaceVehicleReviews = asyncHandler(async (req, res) => {
    try {
        const page = parseInt(req.query.page, 10) || 1;
        const limit = Math.min(parseInt(req.query.limit, 10) || 10, 50);
        const skip = (page - 1) * limit;

        const query = { vehicle: req.params.id, status: 'active', reviewType: 'vehicle' };
        const [items, totalItems] = await Promise.all([
            Review.find(query)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .populate('customer', 'firstName lastName')
                .select('ratings title comment createdAt customer')
                .lean(),
            Review.countDocuments(query)
        ]);

        const reviews = items.map((r) => ({
            id: String(r._id),
            rating: r?.ratings?.overall ?? 0,
            title: r.title || '',
            comment: r.comment || '',
            createdAt: r.createdAt,
            customerName: r.customer
                ? `${r.customer.firstName || ''} ${r.customer.lastName || ''}`.trim()
                : 'Anonymous'
        }));

        const totalPages = Math.ceil(totalItems / limit);
        return sendSuccess(res, 200, 'Vehicle reviews retrieved successfully', {
            reviews,
            pagination: {
                currentPage: page,
                totalPages,
                totalItems,
                itemsPerPage: limit,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1
            }
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to get vehicle reviews', error);
    }
});
