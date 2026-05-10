const {
    Vehicle,
    User,
    Notification,
    ServiceProvider,
    Booking,
    DamageReport,
    Review,
    ProviderReview,
    Driver
} = require('../../models');
const { sendSuccess, sendError, asyncHandler } = require('../../services/responseService');

/**
 * Permanently remove a vehicle and related docs. Fails if any booking references the vehicle.
 * @returns {{ ok: true } | { ok: false, status: number, message: string }}
 */
async function removeVehicleAndRelatedDocs(vehicleId) {
    const vehicle = await Vehicle.findById(vehicleId);
    if (!vehicle) {
        return { ok: false, status: 404, message: 'Vehicle not found' };
    }

    const bookingCount = await Booking.countDocuments({ vehicle: vehicle._id });
    if (bookingCount > 0) {
        return {
            ok: false,
            status: 409,
            message: `Cannot delete vehicle: ${bookingCount} booking(s) still reference it. Resolve those bookings first.`
        };
    }

    await DamageReport.deleteMany({ vehicle: vehicle._id });
    await Review.deleteMany({ vehicle: vehicle._id });
    await ProviderReview.deleteMany({ vehicle: vehicle._id });
    await User.updateMany({}, { $pull: { favoriteVehicles: { vehicle: vehicle._id } } });
    await ServiceProvider.updateMany(
        { 'fleet.vehicles': vehicle._id },
        { $pull: { 'fleet.vehicles': vehicle._id } }
    );
    await Notification.deleteMany({
        'relatedEntity.entityType': 'vehicle',
        'relatedEntity.entityId': vehicle._id
    });

    await Vehicle.findByIdAndDelete(vehicle._id);
    return { ok: true };
}

/**
 * @desc    List vehicles for admin (all owners), filter by approvalStatus
 * @route   GET /api/admin/vehicles
 */
exports.getAdminVehicles = asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.approvalStatus) {
        query.approvalStatus = req.query.approvalStatus;
    }
    if (req.query.status) {
        query['availability.status'] = req.query.status;
    }
    if (req.query.category) {
        query.category = req.query.category;
    }

    const [vehicles, totalItems] = await Promise.all([
        Vehicle.find(query)
            .populate('owner', '-password')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Vehicle.countDocuments(query)
    ]);

    const totalPages = Math.ceil(totalItems / limit) || 1;

    sendSuccess(res, 200, 'Vehicles retrieved successfully', {
        vehicles,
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
 * @desc    Approve vehicle listing
 * @route   PATCH /api/admin/vehicles/:id/approve
 */
exports.approveAdminVehicle = asyncHandler(async (req, res) => {
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) {
        return sendError(res, 404, 'Vehicle not found');
    }

    vehicle.approvalStatus = 'approved';
    vehicle.approvedBy = req.user._id;
    vehicle.approvedAt = new Date();
    vehicle.rejectionReason = undefined;
    await vehicle.save();

    await Notification.create([{
        recipient: {
            id: vehicle.owner,
            model: 'ServiceProvider'
        },
        type: 'vehicle_approved',
        title: 'Vehicle approved',
        message: `Your vehicle ${vehicle.make} ${vehicle.model} is approved and visible in the marketplace.`,
        relatedEntity: {
            entityType: 'vehicle',
            entityId: vehicle._id
        },
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    }]);

    sendSuccess(res, 200, 'Vehicle approved successfully', { vehicle });
});

/**
 * @desc    Reject vehicle listing
 * @route   PATCH /api/admin/vehicles/:id/reject
 */
exports.rejectAdminVehicle = asyncHandler(async (req, res) => {
    const { rejectionReason } = req.body;
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) {
        return sendError(res, 404, 'Vehicle not found');
    }

    vehicle.approvalStatus = 'rejected';
    vehicle.rejectionReason = rejectionReason || 'Rejected by admin';
    vehicle.approvedBy = req.user._id;
    vehicle.approvedAt = new Date();
    await vehicle.save();

    await Notification.create([{
        recipient: {
            id: vehicle.owner,
            model: 'ServiceProvider'
        },
        type: 'vehicle_rejected',
        title: 'Vehicle listing rejected',
        message: rejectionReason
            ? `Your vehicle ${vehicle.make} ${vehicle.model} was rejected: ${rejectionReason}`
            : `Your vehicle ${vehicle.make} ${vehicle.model} was rejected.`,
        relatedEntity: {
            entityType: 'vehicle',
            entityId: vehicle._id
        },
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    }]);

    sendSuccess(res, 200, 'Vehicle rejected', { vehicle });
});

/**
 * @desc    Permanently delete a vehicle (no bookings may reference it)
 * @route   DELETE /api/admin/vehicles/:id
 */
exports.deleteAdminVehicle = asyncHandler(async (req, res) => {
    const result = await removeVehicleAndRelatedDocs(req.params.id);
    if (!result.ok) {
        return sendError(res, result.status, result.message);
    }
    sendSuccess(res, 200, 'Vehicle deleted successfully');
});

/**
 * @desc    Pending vehicle and showroom (SP) verification queues
 * @route   GET /api/admin/pending-requests
 */
exports.getAdminPendingRequests = asyncHandler(async (req, res) => {
    const pendingShowrooms = await ServiceProvider.find({
        'verification.status': { $in: ['pending', 'under_review'] },
        'status.isSuspended': { $ne: true },
    })
        .select(
            'companyName email ownerName phone businessAddress businessType registration verification createdAt'
        )
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();

    const showroomRequests = pendingShowrooms.map((sp) => ({
        _id: sp._id,
        companyName: sp.companyName,
        email: sp.email,
        businessType: sp.businessType,
        ownerName: sp.ownerName,
        phone: sp.phone,
        businessAddress: sp.businessAddress,
        registration: sp.registration
            ? {
                businessLicenseNumber: sp.registration.businessLicenseNumber,
                taxId: sp.registration.taxId
            }
            : null,
        verification: {
            status: sp.verification?.status,
            submittedAt: sp.verification?.submittedAt
        }
    }));

    const pendingVehicles = await Vehicle.find({ approvalStatus: 'pending' })
        .populate('owner', 'companyName ownerName email businessAddress phone')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();

    const vehicleRequests = pendingVehicles.map((v) => ({
        _id: v._id,
        vehicleDetails: {
            make: v.make,
            model: v.model,
            year: v.year,
            category: v.category,
            registrationNumber: v.registrationNumber
        },
        images: Array.isArray(v.images) ? v.images : [],
        pricingPerDay: v.pricing?.perDay,
        location: v.location,
        serviceProviderId: v.owner
            ? {
                firstName: v.owner.ownerName?.firstName,
                lastName: v.owner.ownerName?.lastName,
                email: v.owner.email,
                companyName: v.owner.companyName
            }
            : null
    }));

    const pendingDrivers = await Driver.find({ approvalStatus: 'pending' })
        .populate('owner', 'companyName ownerName email phone')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();

    const driverRequests = pendingDrivers.map((d) => ({
        _id: d._id,
        firstName: d.firstName,
        lastName: d.lastName,
        phone: d.phone,
        email: d.email,
        licenseNumber: d.licenseNumber,
        licenseExpiry: d.licenseExpiry,
        photo: d.photo,
        status: d.status,
        serviceProviderId: d.owner
            ? {
                companyName: d.owner.companyName,
                email: d.owner.email,
                ownerName: d.owner.ownerName
            }
            : null
    }));

    const totalVehicle = vehicleRequests.length;
    const totalShowroom = showroomRequests.length;
    const totalDriver = driverRequests.length;

    sendSuccess(res, 200, 'Pending requests retrieved', {
        showroomRequests,
        vehicleRequests,
        driverRequests,
        statistics: {
            totalShowroom,
            totalVehicle,
            totalDriver,
            total: totalShowroom + totalVehicle + totalDriver
        }
    });
});

exports.removeVehicleAndRelatedDocs = removeVehicleAndRelatedDocs;
