const { Booking, Vehicle, Payment, Notification } = require('../models');
const mongoose = require('mongoose');
const { finalizeBookingAsCompleted } = require('../services/bookingFinalize.service');
const bookingInspection = require('../services/bookingInspection.service');
const { buildInspectionRejectionResponse } = require('../utils/inspectionRejectionResponse');

// @desc    Get service provider bookings (with pagination and filters)
// @route   GET /api/service-providers/bookings
// @access  Private (Service Provider)
exports.getProviderBookings = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        // Build query
        const query = { owner: req.serviceProvider._id };

        // Filter by status
        if (req.query.status) {
            query.status = req.query.status;
        }

        // Filter by vehicle
        if (req.query.vehicleId) {
            query.vehicle = req.query.vehicleId;
        }

        // Filter by date range
        if (req.query.startDate || req.query.endDate) {
            query.startDate = {};
            if (req.query.startDate) query.startDate.$gte = new Date(req.query.startDate);
            if (req.query.endDate) query.startDate.$lte = new Date(req.query.endDate);
        }

        // Sorting
        let sortOptions = { createdAt: -1 };
        if (req.query.sortBy) {
            sortOptions = { [req.query.sortBy]: req.query.sortOrder === 'asc' ? 1 : -1 };
        }

        const [bookings, totalBookings] = await Promise.all([
            Booking.find(query)
                .populate('vehicle', 'make model year images registrationNumber')
                .populate(
                    'customer',
                    'firstName lastName email phone profilePicture address driverLicense cnic'
                )
                .populate(
                    'assignedDriver',
                    'firstName lastName phone photo rating dailyRate languages'
                )
                .sort(sortOptions)
                .skip(skip)
                .limit(limit)
                .lean(),
            Booking.countDocuments(query)
        ]);

        const totalPages = Math.ceil(totalBookings / limit);

        res.status(200).json({
            success: true,
            data: bookings,
            pagination: {
                currentPage: page,
                totalPages,
                totalItems: totalBookings,
                itemsPerPage: limit,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1
            }
        });
    } catch (error) {
        console.error('Get provider bookings error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get bookings',
            error: error.message
        });
    }
};

// @desc    Get one booking for this provider
// @route   GET /api/service-providers/bookings/:id
// @access  Private (Service Provider)
exports.getProviderBookingById = async (req, res) => {
    try {
        const booking = await Booking.findOne({
            _id: req.params.id,
            owner: req.serviceProvider._id
        })
            .populate(
                'vehicle',
                'make model year images registrationNumber pricing availability'
            )
            .populate(
                'customer',
                'firstName lastName email phone profilePicture address driverLicense cnic'
            )
            .populate(
                'assignedDriver',
                'firstName lastName phone photo rating dailyRate languages experienceYears bio'
            )
            .lean();

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        res.status(200).json({
            success: true,
            data: booking
        });
    } catch (error) {
        console.error('Get provider booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get booking',
            error: error.message
        });
    }
};

// @desc    Confirm booking
// @route   PATCH /api/service-providers/bookings/:id/confirm
// @access  Private (Service Provider)
exports.confirmBooking = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const booking = await Booking.findOne({
            _id: req.params.id,
            owner: req.serviceProvider._id
        }).session(session);

        if (!booking) {
            await session.abortTransaction();
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        if (booking.status !== 'pending') {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: `Cannot confirm booking with status: ${booking.status}`
            });
        }

        booking.status = 'confirmed';
        await booking.save({ session });

        // Create notification for customer
        await Notification.create([{
            recipient: {
                id: booking.customer,
                model: 'User'
            },
            type: 'booking_confirmed',
            title: 'Booking Confirmed',
            message: 'Your booking has been confirmed by the service provider',
            relatedEntity: {
                entityType: 'booking',
                entityId: booking._id
            }
        }], { session });

        await session.commitTransaction();

        res.status(200).json({
            success: true,
            message: 'Booking confirmed successfully',
            data: booking
        });
    } catch (error) {
        await session.abortTransaction();
        console.error('Confirm booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to confirm booking',
            error: error.message
        });
    } finally {
        session.endSession();
    }
};

// @desc    Reject booking
// @route   PATCH /api/service-providers/bookings/:id/reject
// @access  Private (Service Provider)
exports.rejectBooking = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const { reason } = req.body;

        const booking = await Booking.findOne({
            _id: req.params.id,
            owner: req.serviceProvider._id
        }).session(session);

        if (!booking) {
            await session.abortTransaction();
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        if (booking.status !== 'pending') {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: `Cannot reject booking with status: ${booking.status}`
            });
        }

        booking.status = 'cancelled';
        booking.cancellation = {
            cancelledBy: req.serviceProvider._id,
            cancelledByModel: 'ServiceProvider',
            cancelledAt: new Date(),
            reason: reason || 'Rejected by service provider',
            refundAmount: booking.pricing.total
        };
        await booking.save({ session });

        // Update vehicle availability
        await Vehicle.findByIdAndUpdate(
            booking.vehicle,
            { 'availability.status': 'available' },
            { session }
        );

        // Update payment for refund
        await Payment.findOneAndUpdate(
            { booking: booking._id },
            {
                status: 'refunded',
                'refund.amount': booking.pricing.total,
                'refund.status': 'pending',
                'refund.reason': reason
            },
            { session }
        );

        // Create notification for customer
        await Notification.create([{
            recipient: {
                id: booking.customer,
                model: 'User'
            },
            type: 'booking_cancelled',
            title: 'Booking Rejected',
            message: `Your booking has been rejected. Reason: ${reason}`,
            relatedEntity: {
                entityType: 'booking',
                entityId: booking._id
            }
        }], { session });

        await session.commitTransaction();

        res.status(200).json({
            success: true,
            message: 'Booking rejected successfully',
            data: booking
        });
    } catch (error) {
        await session.abortTransaction();
        console.error('Reject booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to reject booking',
            error: error.message
        });
    } finally {
        session.endSession();
    }
};

// @desc    Start booking (Mark as active)
// @route   PATCH /api/service-providers/bookings/:id/start
// @access  Private (Service Provider)
exports.startBooking = async (req, res) => {
    try {
        const booking = await Booking.findOne({
            _id: req.params.id,
            owner: req.serviceProvider._id
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        if (booking.status !== 'confirmed') {
            return res.status(400).json({
                success: false,
                message: 'Only confirmed bookings can be started'
            });
        }

        booking.status = 'active';
        booking.pickup.actualDate = new Date();
        await booking.save();

        res.status(200).json({
            success: true,
            message: 'Booking started successfully',
            data: booking
        });
    } catch (error) {
        console.error('Start booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to start booking',
            error: error.message
        });
    }
};

// @desc    Complete booking (chauffeur: finalize immediately; self-drive: post photos + AI, await renter ack)
// @route   PATCH /api/service-providers/bookings/:id/complete
// @access  Private (Service Provider)
exports.completeBooking = async (req, res) => {
    try {
        const booking = await Booking.findOne({
            _id: req.params.id,
            owner: req.serviceProvider._id
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        if (!['active', 'overdue'].includes(booking.status)) {
            return res.status(400).json({
                success: false,
                message: `Only active or overdue bookings can be completed (current: ${booking.status})`
            });
        }

        const rt = booking.rentalType || 'self';
        const isChauffeur = rt === 'chauffeur' || rt === 'with_driver';

        if (isChauffeur) {
            const session = await mongoose.startSession();
            session.startTransaction();
            try {
                const b = await Booking.findOne({
                    _id: req.params.id,
                    owner: req.serviceProvider._id
                }).session(session);
                await finalizeBookingAsCompleted(b, { session });
                await session.commitTransaction();
                await b.populate([
                    { path: 'vehicle', select: 'make model year images registrationNumber' },
                    { path: 'customer', select: 'firstName lastName email phone' }
                ]);
                return res.status(200).json({
                    success: true,
                    message: 'Booking completed successfully',
                    data: b
                });
            } catch (e) {
                await session.abortTransaction();
                throw e;
            } finally {
                session.endSession();
            }
        }

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                message:
                    'Self-drive return requires post-rental photos. Upload images (field name: images) when ending the ride.'
            });
        }
        if (req.files.length > 4) {
            return res.status(400).json({
                success: false,
                message: 'You can upload up to 4 return images only.'
            });
        }

        try {
            await bookingInspection.applyPostRentalFromFiles(
                booking,
                req.files,
                req.serviceProvider._id,
                req.body
            );
        } catch (e) {
            if (e.code === bookingInspection.INSPECTION_IMAGES_REJECTED) {
                return res
                    .status(422)
                    .json(buildInspectionRejectionResponse(e.rejectedImages));
            }
            throw e;
        }

        booking.status = 'awaiting_return_inspection';
        if (!booking.return) {
            booking.return = {};
        }
        booking.return.actualDate = new Date();
        booking.actualReturnDate = new Date();
        await booking.save();

        await bookingInspection.notifyDamageReportReady(booking);

        await booking.populate([
            { path: 'vehicle', select: 'make model year images registrationNumber' },
            { path: 'customer', select: 'firstName lastName email phone' }
        ]);

        return res.status(200).json({
            success: true,
            message:
                'Return photos saved and damage comparison generated. The renter will complete return in the app.',
            data: booking
        });
    } catch (error) {
        console.error('Complete booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to complete booking',
            error: error.message
        });
    }
};

// @desc    Host confirms renter paid cash after ride (post-ride manual settlement)
// @route   PATCH /api/service-providers/bookings/:id/confirm-cash-payment
// @access  Private (Service Provider)
exports.confirmCashPayment = async (req, res) => {
    try {
        const booking = await Booking.findOne({
            _id: req.params.id,
            owner: req.serviceProvider._id
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        if (booking.status !== 'completed') {
            return res.status(400).json({
                success: false,
                message: 'Only completed bookings can have cash payment confirmed'
            });
        }

        const payment = await Payment.findOne({
            booking: booking._id,
            paymentGateway: 'manual',
            status: 'pending'
        })
            .sort({ createdAt: -1 })
            .exec();

        if (!payment) {
            return res.status(400).json({
                success: false,
                message: 'No pending cash payment found for this booking'
            });
        }

        if (payment.paymentMethod && payment.paymentMethod.type !== 'cash') {
            return res.status(400).json({
                success: false,
                message: 'This pending payment is not a cash settlement'
            });
        }

        payment.status = 'completed';
        payment.paymentDate = new Date();
        payment.transactionId = payment.transactionId || `CASH-${payment.paymentNumber}`;
        await payment.save();

        booking.payment = booking.payment || {};
        booking.payment.status = 'paid';
        booking.payment.method = 'cash';
        booking.payment.transactionId = payment.transactionId;
        booking.payment.paidAt = new Date();
        await booking.save();

        await booking.populate([
            { path: 'vehicle', select: 'make model year images registrationNumber' },
            { path: 'customer', select: 'firstName lastName email phone' }
        ]);

        return res.status(200).json({
            success: true,
            message: 'Cash payment recorded',
            data: { booking, payment }
        });
    } catch (error) {
        console.error('Confirm cash payment error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to confirm cash payment',
            error: error.message
        });
    }
};

// @desc    Get booking statistics for provider
// @route   GET /api/service-providers/bookings/statistics
// @access  Private (Service Provider)
exports.getBookingStatistics = async (req, res) => {
    try {
        const stats = await Booking.aggregate([
            { $match: { owner: req.serviceProvider._id } },
            {
                $group: {
                    _id: null,
                    totalBookings: { $sum: 1 },
                    pending: {
                        $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
                    },
                    confirmed: {
                        $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] }
                    },
                    active: {
                        $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] }
                    },
                    completed: {
                        $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
                    },
                    cancelled: {
                        $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] }
                    },
                    totalRevenue: {
                        $sum: {
                            $cond: [
                                { $eq: ['$status', 'completed'] },
                                '$pricing.total',
                                0
                            ]
                        }
                    }
                }
            }
        ]);

        res.status(200).json({
            success: true,
            data: stats[0] || {
                totalBookings: 0,
                pending: 0,
                confirmed: 0,
                active: 0,
                completed: 0,
                cancelled: 0,
                totalRevenue: 0
            }
        });
    } catch (error) {
        console.error('Get booking statistics error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get statistics',
            error: error.message
        });
    }
};
