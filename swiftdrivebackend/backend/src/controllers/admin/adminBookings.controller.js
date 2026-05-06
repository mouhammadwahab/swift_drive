const {
    Booking,
    Payment,
    DamageReport,
    Review,
    ProviderReview,
    Conversation,
    Message,
    Notification,
    User,
    Vehicle
} = require('../../models');
const { sendSuccess, sendError, asyncHandler } = require('../../services/responseService');

/**
 * @desc    List bookings (admin)
 * @route   GET /api/admin/bookings
 */
exports.getAdminBookings = asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.status) {
        query.status = req.query.status;
    }
    if (req.query.search && String(req.query.search).trim()) {
        const s = String(req.query.search).trim();
        query.bookingNumber = { $regex: s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    }

    const [bookings, totalItems] = await Promise.all([
        Booking.find(query)
            .populate('vehicle', 'make model year registrationNumber')
            .populate('customer', 'firstName lastName email')
            .populate('owner', 'companyName email')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Booking.countDocuments(query)
    ]);

    const totalPages = Math.ceil(totalItems / limit) || 1;

    sendSuccess(res, 200, 'Bookings retrieved', {
        bookings,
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
 * @desc    Permanently delete a booking and related records (admin)
 * @route   DELETE /api/admin/bookings/:id
 */
exports.deleteAdminBooking = asyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
        return sendError(res, 404, 'Booking not found');
    }

    const bookingId = booking._id;
    const vehicleId = booking.vehicle;

    await Payment.deleteMany({ booking: bookingId });
    await DamageReport.deleteMany({ booking: bookingId });
    await Review.deleteMany({ booking: bookingId });
    await ProviderReview.deleteMany({ booking: bookingId });

    const conversations = await Conversation.find({ relatedBooking: bookingId }).select('_id').lean();
    const conversationIds = conversations.map((c) => c._id);
    if (conversationIds.length) {
        await Message.deleteMany({ conversation: { $in: conversationIds } });
        await Conversation.deleteMany({ _id: { $in: conversationIds } });
    }

    await Notification.deleteMany({
        'relatedEntity.entityType': 'booking',
        'relatedEntity.entityId': bookingId
    });

    await User.updateMany({}, { $pull: { bookingHistory: { bookingId } } });

    const activeStatuses = ['pending', 'confirmed', 'active', 'overdue'];
    if (vehicleId) {
        const otherBlocking = await Booking.countDocuments({
            vehicle: vehicleId,
            _id: { $ne: bookingId },
            status: { $in: activeStatuses }
        });
        if (otherBlocking === 0) {
            await Vehicle.findByIdAndUpdate(vehicleId, { 'availability.status': 'available' });
        }
    }

    await Booking.findByIdAndDelete(bookingId);

    sendSuccess(res, 200, 'Booking deleted successfully');
});
