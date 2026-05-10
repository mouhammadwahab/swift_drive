const { Vehicle, User, Booking, ServiceProvider, Driver } = require('../../models');
const { sendSuccess, sendError, asyncHandler } = require('../../services/responseService');

/**
 * @desc    Dashboard KPIs and recent activity
 * @route   GET /api/admin/dashboard/overview
 */
exports.getAdminDashboardOverview = asyncHandler(async (req, res) => {
    try {
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

        const [
            pendingVehicles,
            pendingDrivers,
            approvedVehicles,
            pendingShowroomVerifications,
            totalCustomers,
            activeCustomers,
            totalBookings,
            statusAgg,
            recentBookingsRaw,
            seriesRaw
        ] = await Promise.all([
            Vehicle.countDocuments({ approvalStatus: 'pending' }),
            Driver.countDocuments({ approvalStatus: 'pending' }),
            Vehicle.countDocuments({ approvalStatus: 'approved' }),
            ServiceProvider.countDocuments({
                'verification.status': { $in: ['pending', 'under_review'] },
                'status.isSuspended': { $ne: true },
            }),
            User.countDocuments({}),
            // Count non-suspended users who are not explicitly deactivated. Omitting `isActive`
            // in older documents means "active" (schema default); { isActive: true } alone under-counts.
            User.countDocuments({
                'accountStatus.isSuspended': { $ne: true },
                $nor: [{ isActive: false }],
            }),
            Booking.countDocuments({}),
            Booking.aggregate([
                { $group: { _id: '$status', count: { $sum: 1 } } }
            ]),
            Booking.find({})
                .sort({ createdAt: -1 })
                .limit(8)
                .populate('vehicle', 'make model year')
                .populate('customer', 'firstName lastName email')
                .lean(),
            Booking.aggregate([
                {
                    $match: {
                        createdAt: { $gte: sixMonthsAgo }
                    }
                },
                {
                    $group: {
                        _id: {
                            $dateToString: { format: '%Y-%m', date: '$createdAt' }
                        },
                        count: { $sum: 1 },
                        revenue: { $sum: '$pricing.total' }
                    }
                },
                { $sort: { _id: 1 } }
            ])
        ]);

        const monthKeyToLabel = (ym) => {
            if (!ym || typeof ym !== 'string') return '';
            const parts = ym.split('-');
            if (parts.length < 2) return ym;
            const y = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10) - 1;
            if (Number.isNaN(y) || Number.isNaN(m)) return ym;
            return new Date(y, m, 1).toLocaleString('en-US', { month: 'short', year: 'numeric' });
        };

        const bookingStatusCounts = {
            pending: 0,
            confirmed: 0,
            active: 0,
            completed: 0,
            cancelled: 0,
            overdue: 0
        };
        statusAgg.forEach((row) => {
            if (row._id && Object.prototype.hasOwnProperty.call(bookingStatusCounts, row._id)) {
                bookingStatusCounts[row._id] = row.count;
            }
        });

        const pendingVehicleRequests = pendingVehicles;
        const pendingDriverRequests = pendingDrivers;
        const pendingRequests =
            pendingVehicleRequests + pendingDriverRequests + pendingShowroomVerifications;

        const recentBookings = recentBookingsRaw.map((b) => ({
            id: String(b._id),
            bookingNumber: b.bookingNumber,
            status: b.status,
            total: b.pricing?.total ?? 0,
            vehicleName: b.vehicle
                ? `${b.vehicle.make || ''} ${b.vehicle.model || ''}`.trim() || 'Vehicle'
                : 'Vehicle',
            customerName: b.customer
                ? `${b.customer.firstName || ''} ${b.customer.lastName || ''}`.trim() || 'Customer'
                : 'Customer'
        }));

        const bookingSeries = seriesRaw.map((row) => {
            const date = row._id;
            return {
                date,
                label: monthKeyToLabel(date),
                count: row.count,
                revenue: row.revenue || 0
            };
        });

        sendSuccess(res, 200, 'Overview loaded', {
            pendingRequests,
            pendingVehicleRequests,
            pendingDriverRequests,
            pendingShowroomVerifications,
            pendingVehicles,
            pendingDrivers,
            approvedVehicles,
            totalCustomers,
            activeCustomers,
            totalBookings,
            bookingStatusCounts,
            bookingSeries,
            recentBookings
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to load overview', error);
    }
});
