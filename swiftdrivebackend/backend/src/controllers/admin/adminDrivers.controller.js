const { Driver, Notification } = require('../../models');
const { sendSuccess, sendError, asyncHandler } = require('../../services/responseService');

/**
 * @desc    List all drivers (admin moderation)
 * @route   GET /api/admin/drivers
 */
exports.getAdminDrivers = asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.approvalStatus) {
        query.approvalStatus = req.query.approvalStatus;
    }
    if (req.query.status) {
        query.status = req.query.status;
    }

    const [drivers, totalItems] = await Promise.all([
        Driver.find(query)
            .populate('owner', 'companyName ownerName email phone')
            .populate('approvedBy', 'firstName lastName email')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Driver.countDocuments(query)
    ]);

    const totalPages = Math.ceil(totalItems / limit) || 1;

    sendSuccess(res, 200, 'Drivers retrieved successfully', {
        drivers,
        pagination: {
            currentPage: page,
            totalPages,
            totalItems,
            itemsPerPage: limit,
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1
        }
    });
});

/**
 * @desc    Approve driver (visible in marketplace when showroom also sets active)
 * @route   PATCH /api/admin/drivers/:id/approve
 */
exports.approveAdminDriver = asyncHandler(async (req, res) => {
    const driver = await Driver.findById(req.params.id);
    if (!driver) {
        return sendError(res, 404, 'Driver not found');
    }

    driver.approvalStatus = 'approved';
    driver.approvedBy = req.user._id;
    driver.approvedAt = new Date();
    driver.rejectionReason = undefined;
    await driver.save();

    const name = [driver.firstName, driver.lastName].filter(Boolean).join(' ').trim() || 'Driver';

    await Notification.create([{
        recipient: {
            id: driver.owner,
            model: 'ServiceProvider'
        },
        type: 'driver_approved',
        title: 'Driver approved',
        message: `${name} is approved and can be assigned to chauffeur bookings.`,
        relatedEntity: {
            entityType: 'driver',
            entityId: driver._id
        },
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    }]);

    sendSuccess(res, 200, 'Driver approved successfully', { driver });
});

/**
 * @desc    Reject driver listing
 * @route   PATCH /api/admin/drivers/:id/reject
 */
exports.rejectAdminDriver = asyncHandler(async (req, res) => {
    const { rejectionReason } = req.body || {};
    const driver = await Driver.findById(req.params.id);
    if (!driver) {
        return sendError(res, 404, 'Driver not found');
    }

    driver.approvalStatus = 'rejected';
    driver.rejectionReason = rejectionReason || 'Rejected by admin';
    driver.approvedBy = req.user._id;
    driver.approvedAt = new Date();
    await driver.save();

    const name = [driver.firstName, driver.lastName].filter(Boolean).join(' ').trim() || 'Driver';

    await Notification.create([{
        recipient: {
            id: driver.owner,
            model: 'ServiceProvider'
        },
        type: 'driver_rejected',
        title: 'Driver not approved',
        message: rejectionReason
            ? `${name}: ${rejectionReason}`
            : `${name} was not approved. Update the profile and resubmit, or contact support.`,
        relatedEntity: {
            entityType: 'driver',
            entityId: driver._id
        },
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    }]);

    sendSuccess(res, 200, 'Driver rejected', { driver });
});
