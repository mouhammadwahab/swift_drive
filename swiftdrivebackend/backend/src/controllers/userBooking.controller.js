const mongoose = require('mongoose');
const { Booking, Vehicle, User, Owner, Review, Payment, Driver, DriverReview } = require('../models');
const { driverPublicApprovedMatch } = require('../utils/driverApproval');
const bookingInspection = require('../services/bookingInspection.service');
const { buildInspectionRejectionResponse } = require('../utils/inspectionRejectionResponse');
const { finalizeBookingAsCompleted } = require('../services/bookingFinalize.service');
const { sendSuccess, sendError } = require('../services/responseService');

/**
 * USER BOOKING CONTROLLER
 * 
 * Handles all booking operations for customers (mobile app users)
 * - Create bookings
 * - View booking history
 * - Cancel bookings
 * - Rate bookings
 */

// ==================== HELPER FUNCTIONS ====================

/**
 * Generate unique booking number
 * Format: BK-YYYYMMDD-XXXXX
 */
const generateBookingNumber = () => {
    const date = new Date();
    const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
    const random = Math.floor(10000 + Math.random() * 90000);
    return `BK-${dateStr}-${random}`;
};

/**
 * Calculate booking pricing
 * @param {number} dailyRate - Daily rental rate
 * @param {Date} startDate - Booking start date
 * @param {Date} endDate - Booking end date
 * @returns {Object} Pricing breakdown
 */
const calculatePricing = (dailyRate, startDate, endDate) => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const days = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
    const numberOfDays = days > 0 ? days : 1;

    const subtotal = dailyRate * numberOfDays;
    const tax = subtotal * 0.15; // 15% tax
    const serviceFee = subtotal * 0.05; // 5% service fee
    const securityDeposit = dailyRate * 2; // 2 days worth as deposit
    const total = subtotal + tax + serviceFee + securityDeposit;

    return {
        dailyRate,
        numberOfDays,
        subtotal,
        tax: Math.round(tax * 100) / 100,
        serviceFee: Math.round(serviceFee * 100) / 100,
        securityDeposit,
        discount: 0,
        total: Math.round(total * 100) / 100,
        currency: 'PKR'
    };
};

/**
 * Daily rate from Vehicle.pricing (schema: perDay; legacy: dailyRate).
 * @param {import('mongoose').Document} vehicle
 * @returns {number|null}
 */
const getVehicleDailyRate = (vehicle) => {
    const p = vehicle.pricing || {};
    const rate = p.perDay ?? p.dailyRate;
    if (rate == null) return null;
    const n = Number(rate);
    return Number.isFinite(n) && n >= 0 ? n : null;
};

/**
 * Whether a vehicle can be booked per Vehicle.js (availability, approval, active).
 * @param {import('mongoose').Document} vehicle
 * @returns {{ ok: boolean, message?: string }}
 */
const canBookVehicle = (vehicle) => {
    if (vehicle.isActive === false) {
        return { ok: false, message: 'Vehicle is not active' };
    }
    const approval = vehicle.approvalStatus;
    if (approval === 'pending' || approval === 'rejected') {
        return {
            ok: false,
            message:
                approval === 'rejected'
                    ? 'Vehicle is not available for rental'
                    : 'Vehicle is pending approval'
        };
    }
    const av = vehicle.availability && vehicle.availability.status;
    if (av && av !== 'available') {
        return { ok: false, message: `Vehicle is not available (status: ${av})` };
    }
    return { ok: true };
};

/**
 * Create or reuse a Payment after the ride ends (mobile /api/users/bookings only).
 * @param {import('mongoose').Document} booking
 * @param {string} customerId
 * @param {string} [settlementMethodRaw]
 * @returns {Promise<{ payment: import('mongoose').Document, settlement: { kind: string } }>}
 */
async function resolvePostRideSettlement(booking, customerId, settlementMethodRaw) {
    const settlement = settlementMethodRaw === 'cash' ? 'cash' : 'card';

    const pricing = booking.pricing || {};
    const amount = pricing.total;
    const payCurrency = String(pricing.currency || 'PKR').toUpperCase();

    const existing = await Payment.findOne({ booking: booking._id })
        .sort({ createdAt: -1 })
        .exec();

    if (existing) {
        if (existing.status === 'completed') {
            return { payment: existing, settlement: { kind: 'already_settled' } };
        }
        if (existing.status === 'pending' || existing.status === 'processing') {
            const existingStripe = existing.paymentGateway === 'stripe';
            const existingCash = existing.paymentGateway === 'manual';
            const wantCard = settlement === 'card';
            const wantCash = settlement === 'cash';

            const reuse =
                (wantCard && existingStripe) || (wantCash && existingCash);
            if (reuse) {
                const kind = existingStripe ? 'stripe' : 'cash_pending';
                return { payment: existing, settlement: { kind } };
            }
            const switched =
                (wantCash && existingStripe) || (wantCard && existingCash);
            if (switched) {
                await Payment.deleteOne({ _id: existing._id });
            } else {
                const kind = existingStripe ? 'stripe' : 'cash_pending';
                return { payment: existing, settlement: { kind } };
            }
        }
    }

    const breakdown = {
        rentalAmount: pricing.subtotal,
        securityDeposit: pricing.securityDeposit,
        tax: pricing.tax,
        serviceFee: pricing.serviceFee,
        discount: pricing.discount ?? 0
    };

    if (settlement === 'cash') {
        const payment = await Payment.create({
            booking: booking._id,
            customer: customerId,
            owner: booking.owner,
            amount,
            currency: payCurrency,
            breakdown,
            paymentMethod: { type: 'cash' },
            paymentGateway: 'manual',
            status: 'pending'
        });
        return { payment, settlement: { kind: 'cash_pending' } };
    }

    const payment = await Payment.create({
        booking: booking._id,
        customer: customerId,
        owner: booking.owner,
        amount,
        currency: payCurrency,
        breakdown,
        paymentMethod: { type: 'card' },
        paymentGateway: 'stripe',
        status: 'pending'
    });
    return { payment, settlement: { kind: 'stripe' } };
}

// ==================== CONTROLLERS ====================

/**
 * @desc    Create a new booking
 * @route   POST /api/users/bookings
 * @access  Protected (Customer)
 * 
 * Expected body:
 * {
 *   "vehicleId": "vehicle_id",
 *   "startDate": "2024-12-20",
 *   "endDate": "2024-12-25",
 *   "pickup": {
 *     "location": "Airport Terminal 1",
 *     "date": "2024-12-20",
 *     "time": "10:00 AM"
 *   },
 *   "return": {
 *     "location": "Airport Terminal 1",
 *     "date": "2024-12-25",
 *     "time": "10:00 AM"
 *   },
 *   "paymentMethod": "card"
 * }
 */
exports.createBooking = async (req, res) => {
    try {
        const {
            vehicleId,
            startDate,
            endDate,
            pickup,
            return: returnDetails,
            paymentMethod,
            notes,
            rentalType: rentalTypeRaw,
            driverId: driverIdRaw
        } = req.body;

        const rentalType =
            rentalTypeRaw === 'chauffeur' || rentalTypeRaw === 'with_driver'
                ? 'chauffeur'
                : 'self';

        // Validate required fields
        if (!vehicleId || !startDate || !endDate || !pickup || !returnDetails) {
            return res.status(400).json({
                success: false,
                message: 'Vehicle ID, dates, pickup and return details are required'
            });
        }

        const customerRow = await User.findById(req.user.id).select(
            'isProfileComplete driverLicense cnic'
        );
        if (!customerRow || !customerRow.isProfileComplete) {
            return res.status(403).json({
                success: false,
                message: 'Please complete your profile before booking',
                code: 'PROFILE_INCOMPLETE'
            });
        }

        if (rentalType === 'self') {
            const dlNum = String(customerRow.driverLicense?.number || '').trim();
            const cnicNum = String(customerRow.cnic || '').trim();
            if (!dlNum) {
                return res.status(400).json({
                    success: false,
                    message:
                        'Self-drive bookings require a driving licence on your profile. Add it under Profile.',
                    code: 'SELF_DRIVE_LICENSE_REQUIRED'
                });
            }
            if (!customerRow.driverLicense?.expiryDate) {
                return res.status(400).json({
                    success: false,
                    message:
                        'Self-drive bookings require a valid licence expiry date on your profile.',
                    code: 'SELF_DRIVE_LICENSE_EXPIRY_REQUIRED'
                });
            }
            if (!cnicNum) {
                return res.status(400).json({
                    success: false,
                    message:
                        'Self-drive bookings require your CNIC on your profile. Add it under Profile.',
                    code: 'SELF_DRIVE_CNIC_REQUIRED'
                });
            }
        }

        // Check if vehicle exists and is available
        const vehicle = await Vehicle.findById(vehicleId).populate('owner');

        if (!vehicle) {
            return res.status(404).json({
                success: false,
                message: 'Vehicle not found'
            });
        }

        const bookable = canBookVehicle(vehicle);
        if (!bookable.ok) {
            return res.status(400).json({
                success: false,
                message: bookable.message || 'Vehicle is not available for booking'
            });
        }

        if (rentalType === 'chauffeur' && vehicle.acceptsDriver !== true) {
            return res.status(400).json({
                success: false,
                message: 'This vehicle does not offer chauffeur (with driver) service'
            });
        }

        // Check if dates are valid
        const start = new Date(startDate);
        const end = new Date(endDate);
        const now = new Date();

        // Resolve and validate the optional chauffeur driver assignment.
        let assignedDriverDoc = null;
        if (rentalType === 'chauffeur' && driverIdRaw) {
            if (!mongoose.Types.ObjectId.isValid(String(driverIdRaw))) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid driver id'
                });
            }
            assignedDriverDoc = await Driver.findOne({
                _id: driverIdRaw,
                owner: vehicle.owner._id,
                status: 'active',
                ...driverPublicApprovedMatch()
            }).select('_id firstName lastName');
            if (!assignedDriverDoc) {
                return res.status(400).json({
                    success: false,
                    message: 'Selected driver is not available for this showroom'
                });
            }
        }

        if (start < now) {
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

        // Check for conflicting bookings
        const conflictingBooking = await Booking.findOne({
            vehicle: vehicleId,
            status: { $in: ['confirmed', 'active', 'pending'] },
            $or: [
                { startDate: { $lte: end }, endDate: { $gte: start } }
            ]
        });

        if (conflictingBooking) {
            return res.status(400).json({
                success: false,
                message: 'Vehicle is already booked for the selected dates'
            });
        }

        if (assignedDriverDoc) {
            const driverConflict = await Booking.findOne({
                assignedDriver: assignedDriverDoc._id,
                status: { $in: ['confirmed', 'active', 'pending'] },
                $or: [
                    { startDate: { $lte: end }, endDate: { $gte: start } }
                ]
            }).select('_id');
            if (driverConflict) {
                return res.status(400).json({
                    success: false,
                    message: 'Selected driver is already booked for the selected dates'
                });
            }
        }

        const dailyRateNum = getVehicleDailyRate(vehicle);
        if (dailyRateNum == null) {
            return res.status(400).json({
                success: false,
                message: 'Vehicle has no valid daily pricing'
            });
        }

        // Calculate pricing
        const pricing = calculatePricing(dailyRateNum, start, end);

        // Create booking
        const bookingNumber = generateBookingNumber();

        const booking = await Booking.create({
            bookingNumber,
            customer: req.user.id,
            vehicle: vehicleId,
            owner: vehicle.owner._id,
            startDate: start,
            endDate: end,
            pricing,
            pickup: {
                location: pickup.location,
                date: new Date(pickup.date),
                time: pickup.time
            },
            return: {
                location: returnDetails.location,
                date: new Date(returnDetails.date),
                time: returnDetails.time
            },
            payment: {
                method: paymentMethod || 'card',
                status: 'pending'
            },
            notes: notes || '',
            rentalType,
            assignedDriver: assignedDriverDoc ? assignedDriverDoc._id : undefined,
            status: 'pending'
        });

        // Update user booking history
        await User.findByIdAndUpdate(req.user.id, {
            $push: {
                bookingHistory: {
                    bookingId: booking._id,
                    vehicleId: vehicle._id,
                    bookingDate: new Date(),
                    status: 'active'
                }
            }
        });

        // Populate booking details
        await booking.populate([
            { path: 'vehicle', select: 'make model year images pricing category acceptsCashSettlement acceptsDriver' },
            { path: 'owner', select: 'firstName lastName businessName phone email' },
            { path: 'assignedDriver', select: 'firstName lastName phone photo rating dailyRate languages' }
        ]);

        res.status(201).json({
            success: true,
            message: 'Booking created successfully. Waiting for owner confirmation.',
            data: { booking, payment: null }
        });

    } catch (error) {
        console.error('Create Booking Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating booking',
            error: error.message
        });
    }
};

/**
 * @desc    Get all user bookings
 * @route   GET /api/users/bookings
 * @access  Protected (Customer)
 * @query   ?status=active&page=1&limit=10
 */
exports.getMyBookings = async (req, res) => {
    try {
        const { status, page = 1, limit = 10 } = req.query;
        const skip = (page - 1) * limit;

        // Build filter
        const filter = { customer: req.user.id };
        if (status) {
            filter.status = status;
        }

        // Get bookings with pagination (plain objects so we can attach pendingStripePayment)
        const bookings = await Booking.find(filter)
            .populate(
                'vehicle',
                'make model year images pricing category location acceptsCashSettlement acceptsDriver'
            )
            .populate('owner', 'firstName lastName businessName phone email')
            .populate('assignedDriver', 'firstName lastName phone photo rating dailyRate languages')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit))
            .lean();

        const ids = bookings.map((b) => b._id);
        // Any unsettled payment (Stripe checkout or manual/cash awaiting host confirm).
        const pendingPayments = await Payment.find({
            booking: { $in: ids },
            status: { $in: ['pending', 'processing'] }
        })
            .sort({ createdAt: -1 })
            .select('_id booking status paymentGateway paymentMethod')
            .lean();

        const latestPendingByBooking = new Map();
        for (const p of pendingPayments) {
            const key = String(p.booking);
            if (!latestPendingByBooking.has(key)) {
                latestPendingByBooking.set(key, p);
            }
        }

        for (const b of bookings) {
            const p = latestPendingByBooking.get(String(b._id));
            b.pendingStripePayment = p
                ? {
                      _id: p._id,
                      status: p.status,
                      paymentGateway: p.paymentGateway,
                      paymentMethodType: p.paymentMethod?.type
                  }
                : null;
        }

        const total = await Booking.countDocuments(filter);

        res.status(200).json({
            success: true,
            count: bookings.length,
            total,
            page: parseInt(page),
            pages: Math.ceil(total / limit),
            data: { bookings }
        });

    } catch (error) {
        console.error('Get My Bookings Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching bookings',
            error: error.message
        });
    }
};

/**
 * @desc    Get single booking details
 * @route   GET /api/users/bookings/:id
 * @access  Protected (Customer)
 */
exports.getBookingById = async (req, res) => {
    try {
        const booking = await Booking.findOne({
            _id: req.params.id,
            customer: req.user.id
        })
            .populate('vehicle')
            .populate('owner', 'firstName lastName businessName phone email profilePicture')
            .populate('assignedDriver', 'firstName lastName phone photo rating dailyRate languages experienceYears bio')
            .populate('payment.transactionId');

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        res.status(200).json({
            success: true,
            data: { booking }
        });

    } catch (error) {
        console.error('Get Booking Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching booking',
            error: error.message
        });
    }
};

/**
 * @desc    Cancel a booking
 * @route   PUT /api/users/bookings/:id/cancel
 * @access  Protected (Customer)
 */
exports.cancelBooking = async (req, res) => {
    try {
        const { cancellationReason } = req.body;

        const booking = await Booking.findOne({
            _id: req.params.id,
            customer: req.user.id
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        // Check if booking can be cancelled
        if (['completed', 'cancelled', 'active'].includes(booking.status)) {
            return res.status(400).json({
                success: false,
                message: `Cannot cancel booking with status: ${booking.status}`
            });
        }

        // Update booking status
        booking.status = 'cancelled';
        booking.cancellation = {
            cancelledBy: req.user._id,
            cancelledByModel: 'User',
            reason: cancellationReason || 'Customer requested cancellation',
            cancelledAt: new Date(),
            refundAmount: booking.pricing.total // Full refund for now
        };

        await booking.save();

        // Update user booking history
        await User.findByIdAndUpdate(req.user.id, {
            $set: {
                'bookingHistory.$[elem].status': 'cancelled'
            }
        }, {
            arrayFilters: [{ 'elem.bookingId': booking._id }]
        });

        res.status(200).json({
            success: true,
            message: 'Booking cancelled successfully',
            data: { booking }
        });

    } catch (error) {
        console.error('Cancel Booking Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error cancelling booking',
            error: error.message
        });
    }
};

/**
 * @desc    Get booking statistics for user
 * @route   GET /api/users/bookings/statistics
 * @access  Protected (Customer)
 */
exports.getBookingStatistics = async (req, res) => {
    try {
        const stats = await Booking.aggregate([
            { $match: { customer: req.user._id } },
            {
                $group: {
                    _id: '$status',
                    count: { $sum: 1 },
                    totalSpent: { $sum: '$pricing.total' }
                }
            }
        ]);

        const totalBookings = await Booking.countDocuments({ customer: req.user.id });

        res.status(200).json({
            success: true,
            data: {
                totalBookings,
                byStatus: stats,
                summary: {
                    active: stats.find(s => s._id === 'active')?.count || 0,
                    completed: stats.find(s => s._id === 'completed')?.count || 0,
                    cancelled: stats.find(s => s._id === 'cancelled')?.count || 0,
                    pending: stats.find(s => s._id === 'pending')?.count || 0
                }
            }
        });

    } catch (error) {
        console.error('Get Booking Statistics Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching statistics',
            error: error.message
        });
    }
};

/**
 * @desc    Update payment status (for testing - will be replaced by payment gateway)
 * @route   PUT /api/users/bookings/:id/payment
 * @access  Protected (Customer)
 */
exports.updatePaymentStatus = async (req, res) => {
    try {
        if (process.env.NODE_ENV === 'production') {
            return res.status(403).json({
                success: false,
                message: 'Manual payment updates are disabled in production. Use Stripe checkout.'
            });
        }

        const { paymentMethod, transactionId } = req.body;

        const booking = await Booking.findOne({
            _id: req.params.id,
            customer: req.user.id
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        booking.payment.status = 'paid';
        booking.payment.method = paymentMethod;
        booking.payment.transactionId = transactionId;
        booking.payment.paidAt = new Date();
        booking.status = 'confirmed';

        await booking.save();

        res.status(200).json({
            success: true,
            message: 'Payment updated successfully',
            data: { booking }
        });

    } catch (error) {
        console.error('Update Payment Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating payment',
            error: error.message
        });
    }
};

/**
 * @desc    Customer uploads pre-rental inspection (self-drive only)
 * @route   POST /api/users/bookings/:id/pre-inspection
 */
exports.submitCustomerPreInspection = async (req, res) => {
    try {
        const booking = await Booking.findOne({
            _id: req.params.id,
            customer: req.user._id || req.user.id
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        const rt = booking.rentalType || 'self';
        if (rt !== 'self') {
            return res.status(400).json({
                success: false,
                message: 'Pre-rental AI inspection applies to self-drive bookings only.'
            });
        }

        if (!['pending', 'confirmed'].includes(booking.status)) {
            return res.status(400).json({
                success: false,
                message: `Cannot upload pre-inspection for status: ${booking.status}`
            });
        }

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'At least one image is required (field name: images).'
            });
        }
        if (req.files.length > 4) {
            return res.status(400).json({
                success: false,
                message: 'You can upload up to 4 images only.'
            });
        }

        let result;
        try {
            result = await bookingInspection.applyPreRentalFromFiles(
                booking,
                req.files,
                req.user._id || req.user.id,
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

        const updated = await Booking.findById(booking._id).populate([
            { path: 'vehicle', select: 'make model year images pricing category location' },
            { path: 'owner', select: 'firstName lastName businessName phone email' }
        ]);

        res.status(200).json({
            success: true,
            message: 'Pre-rental inspection saved',
            data: {
                imagesUploaded: result.imagesUploaded,
                damagesDetected: result.damagesDetected,
                damages: result.allDamages,
                rejectedImages: result.rejectedImages || [],
                booking: updated
            }
        });
    } catch (error) {
        console.error('submitCustomerPreInspection Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error saving pre-inspection',
            error: error.message
        });
    }
};

/**
 * @desc    Customer confirms vehicle pickup (after pre-rental flow)
 * @route   PATCH /api/users/bookings/:id/confirm-pickup
 */
exports.confirmPickupAfterPreRental = async (req, res) => {
    try {
        const booking = await Booking.findOne({
            _id: req.params.id,
            customer: req.user._id || req.user.id
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        if (!['pending', 'confirmed'].includes(booking.status)) {
            return res.status(400).json({
                success: false,
                message: `Cannot confirm pickup for status: ${booking.status}`
            });
        }

        const rt = booking.rentalType || 'self';
        if (rt === 'self') {
            const hasPre = (booking.inspection?.preRental?.images?.length ?? 0) > 0;
            if (!hasPre) {
                return res.status(400).json({
                    success: false,
                    message:
                        'Self-drive pickup requires pre-rental photos first. Upload them via pre-inspection, then confirm pickup.'
                });
            }
        }

        booking.status = 'active';
        booking.pickup.actualDate = new Date();
        booking.pickup.completedBy = req.user._id || req.user.id;
        await booking.save();

        await booking.populate([
            { path: 'vehicle', select: 'make model year images pricing category location' },
            { path: 'owner', select: 'firstName lastName businessName phone email' }
        ]);

        res.status(200).json({
            success: true,
            message: 'Pickup confirmed',
            data: { booking }
        });
    } catch (error) {
        console.error('Confirm pickup Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error confirming pickup',
            error: error.message
        });
    }
};

/**
 * @desc    Create a vehicle review for a completed booking (one per booking/customer)
 * @route   POST /api/users/bookings/:id/review
 * @access  Protected (Customer)
 *
 * Body:
 *  {
 *    "rating": 1-5,
 *    "comment": "text",
 *    "title": "optional"
 *  }
 */
exports.createVehicleReviewForBooking = async (req, res) => {
    try {
        const bookingId = req.params.id;
        const userId = req.user._id || req.user.id;

        const booking = await Booking.findOne({
            _id: bookingId,
            customer: userId
        })
            .populate('vehicle')
            .populate('owner')
            .select('status vehicle owner customer rentalType');

        if (!booking) {
            return sendError(res, 404, 'Booking not found');
        }

        if (booking.status !== 'completed') {
            return sendError(res, 400, 'You can only review after the booking is completed.');
        }

        const existing = await Review.findOne({
            booking: booking._id,
            customer: userId
        }).select('_id');
        if (existing) {
            return sendError(res, 409, 'You already submitted a review for this booking.');
        }

        const rating = Number(req.body?.rating);
        const comment = String(req.body?.comment || '').trim();
        const title = String(req.body?.title || '').trim();

        if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
            return sendError(res, 400, 'Rating must be a number between 1 and 5.');
        }
        if (comment.length < 10) {
            return sendError(res, 400, 'Comment must be at least 10 characters.');
        }

        const vehicleId = booking.vehicle?._id || booking.vehicle;
        const ownerId = booking.owner?._id || booking.owner;
        if (!vehicleId || !ownerId) {
            return sendError(res, 400, 'Booking is missing vehicle/owner reference.');
        }

        const review = await Review.create({
            booking: booking._id,
            vehicle: vehicleId,
            customer: userId,
            owner: ownerId,
            reviewType: 'vehicle',
            ratings: { overall: rating },
            title: title || undefined,
            comment,
            status: 'active',
            isVerified: true
        });

        return sendSuccess(res, 201, 'Review submitted successfully', {
            review: {
                id: String(review._id),
                rating: review.ratings?.overall ?? rating,
                title: review.title || '',
                comment: review.comment || comment,
                createdAt: review.createdAt
            }
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to submit review', error);
    }
};

/**
 * @desc    Submit a review for the chauffeur driver assigned to a completed booking.
 * @route   POST /api/users/bookings/:id/driver-review
 * @access  Protected (Customer)
 *
 * Body: { rating: 1-5, comment: string, tags?: string[] }
 */
exports.submitDriverReview = async (req, res) => {
    try {
        const userId = req.user._id || req.user.id;

        const booking = await Booking.findOne({
            _id: req.params.id,
            customer: userId
        }).select('status rentalType assignedDriver owner driverReviewed');

        if (!booking) return sendError(res, 404, 'Booking not found');
        if (booking.rentalType !== 'chauffeur') {
            return sendError(res, 400, 'Driver review only applies to chauffeur bookings.');
        }
        if (!booking.assignedDriver) {
            return sendError(res, 400, 'No driver was assigned to this booking.');
        }
        if (booking.status !== 'completed') {
            return sendError(res, 400, 'You can only review your driver after the booking is completed.');
        }
        if (booking.driverReviewed) {
            return sendError(res, 409, 'You already submitted a review for this driver.');
        }

        const rating = Number(req.body?.rating);
        const comment = String(req.body?.comment || '').trim();
        const tagsRaw = req.body?.tags;
        const tags = Array.isArray(tagsRaw)
            ? tagsRaw.filter((t) => typeof t === 'string').map((t) => t.trim()).filter(Boolean)
            : [];

        if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
            return sendError(res, 400, 'Rating must be between 1 and 5.');
        }
        if (comment.length < 10) {
            return sendError(res, 400, 'Comment must be at least 10 characters.');
        }

        const review = await DriverReview.create({
            driver: booking.assignedDriver,
            serviceProvider: booking.owner,
            customer: userId,
            booking: booking._id,
            rating,
            comment,
            tags
        });

        await Booking.updateOne({ _id: booking._id }, { $set: { driverReviewed: true } });

        return sendSuccess(res, 201, 'Driver review submitted', {
            review: {
                id: String(review._id),
                rating: review.rating,
                comment: review.comment,
                tags: review.tags,
                createdAt: review.createdAt
            }
        });
    } catch (error) {
        if (error && error.code === 11000) {
            return sendError(res, 409, 'You already submitted a review for this driver.');
        }
        return sendError(res, 500, 'Failed to submit driver review', error);
    }
};

/**
 * @desc    Customer completes return inspection / handoff
 * @route   PATCH /api/users/bookings/:id/finish-return
 */
exports.finishReturnInspection = async (req, res) => {
    try {
        const customerId = req.user._id || req.user.id;

        const booking = await Booking.findOne({
            _id: req.params.id,
            customer: customerId
        }).populate('vehicle', 'acceptsCashSettlement acceptsDriver pricing');

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        const rt = booking.rentalType || 'self';

        // Self-drive: renter acknowledges return after owner submitted post-ride AI inspection.
        if (rt === 'self') {
            if (booking.status !== 'awaiting_return_inspection') {
                return res.status(400).json({
                    success: false,
                    message:
                        booking.status === 'active'
                            ? 'Your host must end the ride and submit return photos before you can complete return.'
                            : `Return completion not available for status: ${booking.status}`
                });
            }
        } else {
            // Chauffeur / with driver: allow settlement while active, and also after
            // the host has completed the booking (status: completed).
            if (booking.status !== 'active' && booking.status !== 'completed') {
                return res.status(400).json({
                    success: false,
                    message: `Return completion requires active or completed rental; current status: ${booking.status}`
                });
            }
        }

        if (!booking.return) booking.return = {};
        booking.return.completedBy = customerId;

        const vehicleDoc =
            booking.vehicle && typeof booking.vehicle === 'object'
                ? booking.vehicle
                : await Vehicle.findById(booking.vehicle).select('acceptsCashSettlement acceptsDriver pricing');

        if (!vehicleDoc) {
            return res.status(500).json({
                success: false,
                message: 'Vehicle not found for settlement'
            });
        }

        // Create Payment (or reuse) before marking the booking completed so failures stay retryable.
        const { payment, settlement } = await resolvePostRideSettlement(
            booking,
            customerId,
            req.body && req.body.settlementMethod
        );

        if (settlement.kind === 'stripe' || settlement.kind === 'cash_pending') {
            if (!booking.payment) booking.payment = {};
            booking.payment.method = settlement.kind === 'stripe' ? 'card' : 'cash';
            booking.payment.status = 'pending';
        }

        // If the host already completed the booking (chauffeur flow), do not
        // finalize again (would double-count stats). Just persist settlement info.
        if (booking.status !== 'completed') {
            await finalizeBookingAsCompleted(booking, {});
        } else {
            await booking.save();
        }

        await booking.populate([
            {
                path: 'vehicle',
                select:
                    'make model year images pricing category location acceptsCashSettlement acceptsDriver'
            },
            { path: 'owner', select: 'firstName lastName businessName phone email' }
        ]);

        res.status(200).json({
            success: true,
            message: 'Return completed',
            data: { booking, payment, settlement }
        });
    } catch (error) {
        console.error('Finish return Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error completing return',
            error: error.message
        });
    }
};
