const { Booking, Vehicle, ServiceProvider, User, Payment, Notification } = require('../models');
const mongoose = require('mongoose');

// @desc    Check vehicle availability for dates
// @route   POST /api/bookings/check-availability
// @access  Public
exports.checkAvailability = async (req, res) => {
    try {
        const { vehicleId, startDate, endDate } = req.body;

        if (!vehicleId || !startDate || !endDate) {
            return res.status(400).json({
                success: false,
                message: 'Vehicle ID, start date, and end date are required'
            });
        }

        // Validate dates
        const start = new Date(startDate);
        const end = new Date(endDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (start < today) {
            return res.status(400).json({
                success: false,
                message: 'Start date cannot be in the past'
            });
        }

        if (end <= start) {
            return res.status(400).json({
                success: false,
                message: 'End date must be after start date'
            });
        }

        // Check if vehicle exists and is active
        const vehicle = await Vehicle.findById(vehicleId)
            .populate('owner', 'companyName rating phone');

        if (!vehicle || !vehicle.isActive) {
            return res.status(404).json({
                success: false,
                message: 'Vehicle not found or not available'
            });
        }

        if (vehicle.approvalStatus !== 'approved') {
            return res.status(400).json({
                success: false,
                message: 'Vehicle is not approved yet'
            });
        }

        // Check for overlapping bookings
        const overlappingBookings = await Booking.find({
            vehicle: vehicleId,
            status: { $in: ['confirmed', 'active', 'pending'] },
            $or: [
                { startDate: { $lte: end }, endDate: { $gte: start } }
            ]
        });

        const isAvailable = overlappingBookings.length === 0;

        // Calculate duration and pricing
        const durationDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
        const subtotal = vehicle.pricing.perDay * durationDays;
        const tax = subtotal * 0.1; // 10% tax
        const serviceFee = subtotal * 0.05; // 5% service fee
        const total = subtotal + tax + serviceFee + vehicle.pricing.securityDeposit;

        res.status(200).json({
            success: true,
            data: {
                available: isAvailable,
                vehicle: {
                    id: vehicle._id,
                    make: vehicle.make,
                    model: vehicle.model,
                    year: vehicle.year,
                    category: vehicle.category,
                    images: vehicle.images,
                    rating: vehicle.rating,
                    owner: vehicle.owner
                },
                pricing: {
                    perDay: vehicle.pricing.perDay,
                    duration: durationDays,
                    subtotal,
                    tax,
                    serviceFee,
                    securityDeposit: vehicle.pricing.securityDeposit,
                    total,
                    currency: vehicle.pricing.currency
                },
                unavailableDates: overlappingBookings.map(b => ({
                    startDate: b.startDate,
                    endDate: b.endDate
                }))
            }
        });
    } catch (error) {
        console.error('Check availability error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to check availability',
            error: error.message
        });
    }
};

// @desc    Create new booking
// @route   POST /api/bookings
// @access  Private (Customer)
exports.createBooking = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const {
            vehicleId,
            startDate,
            endDate,
            rentType, // 'self_drive' or 'with_driver'
            pickupLocation,
            returnLocation,
            pickupTime,
            returnTime,
            specialRequests
        } = req.body;

        // Validate required fields
        if (!vehicleId || !startDate || !endDate || !rentType) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: 'Missing required fields'
            });
        }

        const customerRow = await User.findById(req.user._id)
            .select('isProfileComplete driverLicense cnic')
            .session(session);
        if (!customerRow || !customerRow.isProfileComplete) {
            await session.abortTransaction();
            return res.status(403).json({
                success: false,
                message: 'Please complete your profile before booking',
                code: 'PROFILE_INCOMPLETE'
            });
        }

        const rentalType =
            rentType === 'with_driver' ? 'chauffeur' : 'self';
        if (rentalType === 'self') {
            const dlNum = String(customerRow.driverLicense?.number || '').trim();
            const cnicNum = String(customerRow.cnic || '').trim();
            if (!dlNum || !customerRow.driverLicense?.expiryDate) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message:
                        'Self-drive bookings require a valid driving licence on your profile.',
                    code: 'SELF_DRIVE_LICENSE_REQUIRED'
                });
            }
            if (!cnicNum) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message:
                        'Self-drive bookings require your CNIC on your profile.',
                    code: 'SELF_DRIVE_CNIC_REQUIRED'
                });
            }
        }

        // Get vehicle with owner details
        const vehicle = await Vehicle.findById(vehicleId)
            .populate('owner')
            .session(session);

        if (!vehicle || !vehicle.isActive || vehicle.approvalStatus !== 'approved') {
            await session.abortTransaction();
            return res.status(404).json({
                success: false,
                message: 'Vehicle not available for booking'
            });
        }

        // Check availability again
        const overlappingBookings = await Booking.find({
            vehicle: vehicleId,
            status: { $in: ['confirmed', 'active', 'pending'] },
            $or: [
                { startDate: { $lte: new Date(endDate) }, endDate: { $gte: new Date(startDate) } }
            ]
        }).session(session);

        if (overlappingBookings.length > 0) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: 'Vehicle is not available for selected dates'
            });
        }

        // Calculate pricing
        const start = new Date(startDate);
        const end = new Date(endDate);
        const durationDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
        const dailyRate = vehicle.pricing.perDay;
        const subtotal = dailyRate * durationDays;
        const tax = subtotal * 0.1;
        const serviceFee = subtotal * 0.05;
        const securityDeposit = vehicle.pricing.securityDeposit;
        const total = subtotal + tax + serviceFee + securityDeposit;

        if (rentalType === 'chauffeur' && vehicle.acceptsDriver !== true) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: 'This vehicle does not offer chauffeur (with driver) service'
            });
        }

        // Create booking
        const booking = await Booking.create([{
            customer: req.user._id,
            vehicle: vehicleId,
            owner: vehicle.owner._id,
            startDate: start,
            endDate: end,
            rentalType,
            pricing: {
                dailyRate,
                numberOfDays: durationDays,
                subtotal,
                tax,
                serviceFee,
                securityDeposit,
                total,
                currency: vehicle.pricing.currency
            },
            pickup: {
                location: pickupLocation || vehicle.location.address,
                date: start,
                time: pickupTime || '10:00'
            },
            return: {
                location: returnLocation || vehicle.location.address,
                date: end,
                time: returnTime || '10:00'
            },
            specialRequests,
            status: 'pending'
        }], { session });

        // Update vehicle status
        vehicle.availability.status = 'booked';
        await vehicle.save({ session });

        // Create payment record
        const payment = await Payment.create([{
            booking: booking[0]._id,
            customer: req.user._id,
            owner: vehicle.owner._id,
            amount: total,
            currency: vehicle.pricing.currency,
            breakdown: {
                rentalAmount: subtotal,
                securityDeposit,
                tax,
                serviceFee
            },
            paymentMethod: { type: 'card' },
            paymentGateway: 'stripe',
            status: 'pending'
        }], { session });

        // Create notification for service provider
        await Notification.create([{
            recipient: {
                id: vehicle.owner._id,
                model: 'ServiceProvider'
            },
            type: 'new_booking',
            title: 'New Booking Request',
            message: `New booking request for ${vehicle.make} ${vehicle.model}`,
            relatedEntity: {
                entityType: 'booking',
                entityId: booking[0]._id
            }
        }], { session });

        await session.commitTransaction();

        // Populate booking for response
        const populatedBooking = await Booking.findById(booking[0]._id)
            .populate('vehicle', 'make model year images pricing')
            .populate('owner', 'companyName phone email rating');

        res.status(201).json({
            success: true,
            message: 'Booking created successfully',
            data: {
                booking: populatedBooking,
                payment: payment[0]
            }
        });
    } catch (error) {
        await session.abortTransaction();
        console.error('Create booking error:', error);
        res.status(400).json({
            success: false,
            message: 'Failed to create booking',
            error: error.message
        });
    } finally {
        session.endSession();
    }
};

// @desc    Get customer bookings (with pagination and filters)
// @route   GET /api/bookings
// @access  Private (Customer)
exports.getCustomerBookings = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        // Build query
        const query = { customer: req.user._id };

        // Filter by status
        if (req.query.status) {
            query.status = req.query.status;
        }

        // Filter by date range
        if (req.query.startDate || req.query.endDate) {
            query.startDate = {};
            if (req.query.startDate) query.startDate.$gte = new Date(req.query.startDate);
            if (req.query.endDate) query.startDate.$lte = new Date(req.query.endDate);
        }

        // Sorting
        let sortOptions = { createdAt: -1 }; // Default: newest first
        if (req.query.sortBy) {
            sortOptions = { [req.query.sortBy]: req.query.sortOrder === 'asc' ? 1 : -1 };
        }

        const [bookings, totalBookings] = await Promise.all([
            Booking.find(query)
                .populate('vehicle', 'make model year images category pricing location rating')
                .populate('owner', 'companyName phone email rating')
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
        console.error('Get customer bookings error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get bookings',
            error: error.message
        });
    }
};

// @desc    Get single booking details
// @route   GET /api/bookings/:id
// @access  Private
exports.getBookingById = async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id)
            .populate('vehicle', 'make model year images category pricing location specifications features')
            .populate('owner', 'companyName phone email rating businessAddress')
            .populate('customer', 'firstName lastName email phone profilePicture');

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        // Check authorization
        if (booking.customer._id.toString() !== req.user._id.toString() && 
            (!booking.owner || booking.owner._id.toString() !== req.user._id.toString())) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to view this booking'
            });
        }

        res.status(200).json({
            success: true,
            data: booking
        });
    } catch (error) {
        console.error('Get booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get booking',
            error: error.message
        });
    }
};

// @desc    Cancel booking
// @route   PATCH /api/bookings/:id/cancel
// @access  Private
exports.cancelBooking = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const { reason } = req.body;

        const booking = await Booking.findById(req.params.id).session(session);

        if (!booking) {
            await session.abortTransaction();
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        // Check authorization
        if (booking.customer.toString() !== req.user._id.toString()) {
            await session.abortTransaction();
            return res.status(403).json({
                success: false,
                message: 'Not authorized to cancel this booking'
            });
        }

        // Check if booking can be cancelled
        if (!['pending', 'confirmed'].includes(booking.status)) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: `Cannot cancel booking with status: ${booking.status}`
            });
        }

        // Calculate refund amount based on cancellation policy
        const now = new Date();
        const daysUntilStart = Math.ceil((booking.startDate - now) / (1000 * 60 * 60 * 24));
        let refundAmount = 0;

        if (daysUntilStart > 7) {
            refundAmount = booking.pricing.total; // Full refund
        } else if (daysUntilStart > 3) {
            refundAmount = booking.pricing.total * 0.5; // 50% refund
        } // else no refund

        // Update booking
        booking.status = 'cancelled';
        booking.cancellation = {
            cancelledBy: req.user._id,
            cancelledByModel: 'User',
            cancelledAt: new Date(),
            reason,
            refundAmount
        };
        await booking.save({ session });

        // Update vehicle availability
        await Vehicle.findByIdAndUpdate(
            booking.vehicle,
            { 'availability.status': 'available' },
            { session }
        );

        // Update payment
        if (refundAmount > 0) {
            await Payment.findOneAndUpdate(
                { booking: booking._id },
                {
                    status: refundAmount === booking.pricing.total ? 'refunded' : 'partially_refunded',
                    'refund.amount': refundAmount,
                    'refund.status': 'pending',
                    'refund.reason': reason
                },
                { session }
            );
        }

        // Create notification for owner
        await Notification.create([{
            recipient: {
                id: booking.owner,
                model: 'ServiceProvider'
            },
            type: 'booking_cancelled',
            title: 'Booking Cancelled',
            message: `Booking has been cancelled by customer`,
            relatedEntity: {
                entityType: 'booking',
                entityId: booking._id
            }
        }], { session });

        await session.commitTransaction();

        res.status(200).json({
            success: true,
            message: 'Booking cancelled successfully',
            data: {
                booking,
                refundAmount
            }
        });
    } catch (error) {
        await session.abortTransaction();
        console.error('Cancel booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to cancel booking',
            error: error.message
        });
    } finally {
        session.endSession();
    }
};

// @desc    Get booking summary
// @route   GET /api/bookings/:id/summary
// @access  Private
exports.getBookingSummary = async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id)
            .populate('vehicle', 'make model year images pricing')
            .select('startDate endDate pricing pickup return status');

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        res.status(200).json({
            success: true,
            data: {
                rentType: booking.pickup.location === booking.return.location ? 'Self-Driver' : 'With Driver',
                duration: `${booking.pricing.numberOfDays} days`,
                pickUp: {
                    date: booking.startDate,
                    time: booking.pickup.time
                },
                return: {
                    date: booking.endDate,
                    time: booking.return.time
                },
                totalCost: booking.pricing.total,
                vehicle: booking.vehicle
            }
        });
    } catch (error) {
        console.error('Get booking summary error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get booking summary',
            error: error.message
        });
    }
};
