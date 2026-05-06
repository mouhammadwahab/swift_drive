const {
    ServiceProvider,
    User,
    DamageReport,
    Vehicle,
    Booking,
    Payment,
    ProviderReview,
    Conversation,
    Message,
    Notification
} = require('../../models');
const { sendSuccess, sendError, asyncHandler } = require('../../services/responseService');
const notificationService = require('../../services/notificationService');
const { removeVehicleAndRelatedDocs } = require('./adminVehicles.controller');

// @desc    Get all service providers (with filters)
// @route   GET /api/admin/service-providers
// @access  Private (Admin)
exports.getAllServiceProviders = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const skip = (page - 1) * limit;

        // Build query
        const query = {};

        // Filter by verification status
        if (req.query.verificationStatus) {
            query['verification.status'] = req.query.verificationStatus;
        }

        // Filter by business type
        if (req.query.businessType) {
            query.businessType = req.query.businessType;
        }

        // Filter by active status
        if (req.query.isActive !== undefined) {
            query['status.isActive'] = req.query.isActive === 'true';
        }

        // Search by company name or email
        if (req.query.search) {
            query.$or = [
                { companyName: { $regex: req.query.search, $options: 'i' } },
                { email: { $regex: req.query.search, $options: 'i' } }
            ];
        }

        // Sorting
        let sortOptions = {};
        if (req.query.sortBy) {
            const sortOrder = req.query.sortOrder === 'desc' ? -1 : 1;
            sortOptions[req.query.sortBy] = sortOrder;
        } else {
            sortOptions = { createdAt: -1 };
        }

        const [serviceProviders, totalCount] = await Promise.all([
            ServiceProvider.find(query)
                .sort(sortOptions)
                .skip(skip)
                .limit(limit)
                .select('-password')
                .lean(),
            ServiceProvider.countDocuments(query)
        ]);

        const totalPages = Math.ceil(totalCount / limit);

        res.status(200).json({
            success: true,
            data: serviceProviders,
            pagination: {
                currentPage: page,
                totalPages,
                totalItems: totalCount,
                itemsPerPage: limit,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1
            }
        });
    } catch (error) {
        console.error('Get service providers error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get service providers',
            error: error.message
        });
    }
};

// @desc    Get single service provider details
// @route   GET /api/admin/service-providers/:id
// @access  Private (Admin)
exports.getServiceProviderById = async (req, res) => {
    try {
        const serviceProvider = await ServiceProvider.findById(req.params.id)
            .select('-password')
            .populate('fleet.vehicles', 'make model year registrationNumber category')
            .lean();

        if (!serviceProvider) {
            return res.status(404).json({
                success: false,
                message: 'Service provider not found'
            });
        }

        res.status(200).json({
            success: true,
            data: serviceProvider
        });
    } catch (error) {
        console.error('Get service provider error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get service provider',
            error: error.message
        });
    }
};

// @desc    Verify/Approve service provider
// @route   PUT /api/admin/service-providers/:id/verify
// @access  Private (Admin)
exports.verifyServiceProvider = async (req, res) => {
    try {
        const serviceProvider = await ServiceProvider.findById(req.params.id);

        if (!serviceProvider) {
            return res.status(404).json({
                success: false,
                message: 'Service provider not found'
            });
        }

        // Check if already verified
        if (serviceProvider.verification.status === 'verified') {
            return res.status(400).json({
                success: false,
                message: 'Service provider is already verified'
            });
        }

        // Update verification status
        serviceProvider.verification.status = 'verified';
        serviceProvider.verification.verifiedAt = new Date();
        serviceProvider.verification.verifiedBy = req.user._id;
        serviceProvider.verification.rejectionReason = undefined;

        // Add verified badge to marketplace
        if (!serviceProvider.marketplace.badges.includes('verified')) {
            serviceProvider.marketplace.badges.push('verified');
        }

        await serviceProvider.save();

        res.status(200).json({
            success: true,
            message: 'Service provider verified successfully',
            data: {
                id: serviceProvider._id,
                companyName: serviceProvider.companyName,
                email: serviceProvider.email,
                verificationStatus: serviceProvider.verification.status,
                verifiedAt: serviceProvider.verification.verifiedAt,
                verifiedBy: req.user.name
            }
        });
    } catch (error) {
        console.error('Verify service provider error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to verify service provider',
            error: error.message
        });
    }
};

// @desc    Reject service provider verification
// @route   PUT /api/admin/service-providers/:id/reject
// @access  Private (Admin)
exports.rejectServiceProvider = async (req, res) => {
    try {
        const { reason } = req.body;

        if (!reason) {
            return res.status(400).json({
                success: false,
                message: 'Rejection reason is required'
            });
        }

        const serviceProvider = await ServiceProvider.findById(req.params.id);

        if (!serviceProvider) {
            return res.status(404).json({
                success: false,
                message: 'Service provider not found'
            });
        }

        // Update verification status
        serviceProvider.verification.status = 'rejected';
        serviceProvider.verification.rejectionReason = reason;
        serviceProvider.verification.verifiedBy = req.user._id;
        serviceProvider.verification.verifiedAt = undefined;

        // Remove verified badge if present
        if (serviceProvider.marketplace?.badges?.includes('verified')) {
            serviceProvider.marketplace.badges = serviceProvider.marketplace.badges.filter(b => b !== 'verified');
        }

        await serviceProvider.save();

        res.status(200).json({
            success: true,
            message: 'Service provider verification rejected',
            data: {
                id: serviceProvider._id,
                companyName: serviceProvider.companyName,
                email: serviceProvider.email,
                verificationStatus: serviceProvider.verification.status,
                rejectionReason: reason
            }
        });
    } catch (error) {
        console.error('Reject service provider error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to reject service provider',
            error: error.message
        });
    }
};

// @desc    Suspend service provider account
// @route   PUT /api/admin/service-providers/:id/suspend
// @access  Private (Admin)
exports.suspendServiceProvider = async (req, res) => {
    try {
        const { reason } = req.body;

        if (!reason) {
            return res.status(400).json({
                success: false,
                message: 'Suspension reason is required'
            });
        }

        const serviceProvider = await ServiceProvider.findById(req.params.id);

        if (!serviceProvider) {
            return res.status(404).json({
                success: false,
                message: 'Service provider not found'
            });
        }

        // Update status
        serviceProvider.status.isSuspended = true;
        serviceProvider.status.suspensionReason = reason;
        serviceProvider.status.suspendedAt = new Date();
        serviceProvider.status.suspendedBy = req.user._id;
        serviceProvider.status.isActive = false;

        // Update verification status
        serviceProvider.verification.status = 'suspended';

        await serviceProvider.save();

        res.status(200).json({
            success: true,
            message: 'Service provider suspended successfully',
            data: {
                id: serviceProvider._id,
                companyName: serviceProvider.companyName,
                email: serviceProvider.email,
                suspensionReason: reason,
                suspendedAt: serviceProvider.status.suspendedAt
            }
        });
    } catch (error) {
        console.error('Suspend service provider error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to suspend service provider',
            error: error.message
        });
    }
};

// @desc    Reactivate suspended service provider
// @route   PUT /api/admin/service-providers/:id/reactivate
// @access  Private (Admin)
exports.reactivateServiceProvider = async (req, res) => {
    try {
        const serviceProvider = await ServiceProvider.findById(req.params.id);

        if (!serviceProvider) {
            return res.status(404).json({
                success: false,
                message: 'Service provider not found'
            });
        }

        // Reactivate account
        serviceProvider.status.isSuspended = false;
        serviceProvider.status.suspensionReason = undefined;
        serviceProvider.status.suspendedAt = undefined;
        serviceProvider.status.suspendedBy = undefined;
        serviceProvider.status.isActive = true;

        // Restore verification status (if it was verified before)
        if (serviceProvider.verification.verifiedAt) {
            serviceProvider.verification.status = 'verified';
        } else {
            serviceProvider.verification.status = 'pending';
        }

        await serviceProvider.save();

        res.status(200).json({
            success: true,
            message: 'Service provider reactivated successfully',
            data: {
                id: serviceProvider._id,
                companyName: serviceProvider.companyName,
                email: serviceProvider.email,
                isActive: serviceProvider.status.isActive,
                verificationStatus: serviceProvider.verification.status
            }
        });
    } catch (error) {
        console.error('Reactivate service provider error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to reactivate service provider',
            error: error.message
        });
    }
};

// @desc    Permanently delete showroom (service provider) when no bookings exist
// @route   DELETE /api/admin/service-providers/:id
// @access  Private (Admin)
exports.deleteAdminServiceProvider = async (req, res) => {
    try {
        const serviceProvider = await ServiceProvider.findById(req.params.id);

        if (!serviceProvider) {
            return res.status(404).json({
                success: false,
                message: 'Service provider not found'
            });
        }

        const bookingCount = await Booking.countDocuments({ owner: serviceProvider._id });
        if (bookingCount > 0) {
            return res.status(409).json({
                success: false,
                message: `Cannot delete showroom: ${bookingCount} booking(s) are tied to this account. Resolve or reassign bookings first.`
            });
        }

        const vehicles = await Vehicle.find({ owner: serviceProvider._id }).select('_id').lean();
        for (const v of vehicles) {
            const result = await removeVehicleAndRelatedDocs(v._id);
            if (!result.ok) {
                return res.status(result.status).json({
                    success: false,
                    message: result.message
                });
            }
        }

        await Payment.deleteMany({ owner: serviceProvider._id });
        await ProviderReview.deleteMany({ serviceProvider: serviceProvider._id });

        const conversations = await Conversation.find({
            participants: { $elemMatch: { user: serviceProvider._id, userModel: 'ServiceProvider' } }
        })
            .select('_id')
            .lean();
        const conversationIds = conversations.map((c) => c._id);
        if (conversationIds.length) {
            await Message.deleteMany({ conversation: { $in: conversationIds } });
            await Conversation.deleteMany({ _id: { $in: conversationIds } });
        }

        await Notification.deleteMany({
            'recipient.id': serviceProvider._id,
            'recipient.model': 'ServiceProvider'
        });

        await ServiceProvider.findByIdAndDelete(serviceProvider._id);

        res.status(200).json({
            success: true,
            message: 'Showroom deleted successfully'
        });
    } catch (error) {
        console.error('Delete service provider error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete showroom',
            error: error.message
        });
    }
};

// @desc    Get verification statistics
// @route   GET /api/admin/service-providers/statistics/verification
// @access  Private (Admin)
exports.getVerificationStatistics = async (req, res) => {
    try {
        const stats = await ServiceProvider.aggregate([
            {
                $group: {
                    _id: '$verification.status',
                    count: { $sum: 1 }
                }
            }
        ]);

        const total = await ServiceProvider.countDocuments();
        const active = await ServiceProvider.countDocuments({ 'status.isActive': true });
        const suspended = await ServiceProvider.countDocuments({ 'status.isSuspended': true });

        const statsObject = {
            total,
            active,
            suspended,
            byStatus: {}
        };

        stats.forEach(stat => {
            statsObject.byStatus[stat._id] = stat.count;
        });

        // Ensure all statuses are present
        ['pending', 'under_review', 'verified', 'rejected', 'suspended'].forEach(status => {
            if (!statsObject.byStatus[status]) {
                statsObject.byStatus[status] = 0;
            }
        });

        res.status(200).json({
            success: true,
            data: statsObject
        });
    } catch (error) {
        console.error('Get statistics error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get statistics',
            error: error.message
        });
    }
};

// @desc    Set / update agreement document for service provider
// @route   PUT /api/admin/service-providers/:id/agreement
// @access  Private (Admin)
exports.setServiceProviderAgreement = async (req, res) => {
    try {
        const { documentUrl, version } = req.body;

        if (!documentUrl && !version) {
            return res.status(400).json({
                success: false,
                message: 'Provide at least one of documentUrl or version'
            });
        }

        const serviceProvider = await ServiceProvider.findById(req.params.id);

        if (!serviceProvider) {
            return res.status(404).json({
                success: false,
                message: 'Service provider not found'
            });
        }

        serviceProvider.agreement = {
            ...serviceProvider.agreement,
            documentUrl: documentUrl || serviceProvider.agreement?.documentUrl,
            version: version || serviceProvider.agreement?.version,
            // If agreement isn't signed yet, keep it pending
            status: serviceProvider.agreement?.status === 'signed' ? 'signed' : 'pending'
        };

        await serviceProvider.save();

        res.status(200).json({
            success: true,
            message: 'Agreement updated successfully',
            data: {
                id: serviceProvider._id,
                companyName: serviceProvider.companyName,
                agreement: serviceProvider.agreement
            }
        });
    } catch (error) {
        console.error('Set agreement error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update agreement',
            error: error.message
        });
    }
};

// ==================== USER MANAGEMENT (FR9) ====================

/**
 * @desc    Get all customers (users)
 * @route   GET /api/admin/customers
 * @access  Private (Admin)
 */
exports.getAllCustomers = asyncHandler(async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const skip = (page - 1) * limit;

        const query = {};

        // Filter by active status
        if (req.query.isActive !== undefined) {
            query.isActive = req.query.isActive === 'true';
        }

        // Filter by suspended status
        if (req.query.isSuspended !== undefined) {
            query['accountStatus.isSuspended'] = req.query.isSuspended === 'true';
        }

        // Filter by verification status
        if (req.query.isVerified !== undefined) {
            query.isVerified = req.query.isVerified === 'true';
        }

        // Search by name or email
        if (req.query.search) {
            query.$or = [
                { firstName: { $regex: req.query.search, $options: 'i' } },
                { lastName: { $regex: req.query.search, $options: 'i' } },
                { email: { $regex: req.query.search, $options: 'i' } },
                { phone: { $regex: req.query.search, $options: 'i' } }
            ];
        }

        // Sort by created date
        const sortOptions = { createdAt: -1 };

        const [users, totalCount] = await Promise.all([
            User.find(query)
                .sort(sortOptions)
                .skip(skip)
                .limit(limit)
                .select('-firebaseUid -savedPaymentMethods -__v'),
            User.countDocuments(query)
        ]);

        const totalPages = Math.ceil(totalCount / limit);

        sendSuccess(res, 200, 'Customers retrieved successfully', {
            users,
            pagination: {
                currentPage: page,
                totalPages,
                totalItems: totalCount,
                itemsPerPage: limit
            }
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to get customers', error);
    }
});

/**
 * @desc    Get customer by ID
 * @route   GET /api/admin/customers/:userId
 * @access  Private (Admin)
 */
exports.getCustomerById = asyncHandler(async (req, res) => {
    try {
        const user = await User.findById(req.params.userId)
            .select('-firebaseUid -savedPaymentMethods')
            .populate('favoriteVehicles.vehicle', 'make model year images pricing');

        if (!user) {
            return sendError(res, 404, 'Customer not found');
        }

        sendSuccess(res, 200, 'Customer retrieved successfully', user);
    } catch (error) {
        return sendError(res, 500, 'Failed to get customer', error);
    }
});

/**
 * @desc    Suspend customer account
 * @route   PATCH /api/admin/customers/:userId/suspend
 * @access  Private (Admin)
 */
exports.suspendCustomer = asyncHandler(async (req, res) => {
    const { reason } = req.body;

    try {
        if (!reason) {
            return sendError(res, 400, 'Suspension reason is required');
        }

        const user = await User.findByIdAndUpdate(
            req.params.userId,
            {
                'accountStatus.isSuspended': true,
                'accountStatus.suspensionReason': reason,
                'accountStatus.suspendedAt': new Date(),
                isActive: false
            },
            { new: true }
        );

        if (!user) {
            return sendError(res, 404, 'Customer not found');
        }

        // Send notification
        await notificationService.createNotification(
            user._id,
            'User',
            'account_suspended',
            'Account Suspended',
            `Your account has been suspended. Reason: ${reason}`,
            { priority: 'high' }
        );

        sendSuccess(res, 200, 'Customer account suspended successfully', {
            userId: user._id,
            suspensionStatus: user.accountStatus
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to suspend customer', error);
    }
});

/**
 * @desc    Reactivate suspended customer account
 * @route   PATCH /api/admin/customers/:userId/reactivate
 * @access  Private (Admin)
 */
exports.reactivateCustomer = asyncHandler(async (req, res) => {
    try {
        const user = await User.findByIdAndUpdate(
            req.params.userId,
            {
                'accountStatus.isSuspended': false,
                'accountStatus.suspensionReason': null,
                'accountStatus.suspendedAt': null,
                isActive: true
            },
            { new: true }
        );

        if (!user) {
            return sendError(res, 404, 'Customer not found');
        }

        // Send notification
        await notificationService.createNotification(
            user._id,
            'User',
            'account_verified',
            'Account Reactivated',
            'Your account has been reactivated.',
            { priority: 'normal' }
        );

        sendSuccess(res, 200, 'Customer account reactivated successfully', {
            userId: user._id,
            suspensionStatus: user.accountStatus
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to reactivate customer', error);
    }
});

// ==================== DAMAGE REPORT REVIEW (FR9) ====================

/**
 * @desc    Get all damage reports (with filters)
 * @route   GET /api/admin/damage-reports
 * @access  Private (Admin)
 */
exports.getDamageReports = asyncHandler(async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const skip = (page - 1) * limit;

        const query = {};

        // Filter by status
        if (req.query.status) {
            query.status = req.query.status;
        }

        // Filter by report type
        if (req.query.reportType) {
            query.reportType = req.query.reportType;
        }

        // Filter by disputed status
        if (req.query.isDisputed !== undefined) {
            query['dispute.isDisputed'] = req.query.isDisputed === 'true';
        }

        const [reports, totalCount] = await Promise.all([
            DamageReport.find(query)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .populate('booking', 'bookingNumber status startDate endDate')
                .populate('vehicle', 'make model year')
                .populate('customer', 'firstName lastName email phone')
                .populate('owner', 'companyName email phone'),
            DamageReport.countDocuments(query)
        ]);

        const totalPages = Math.ceil(totalCount / limit);

        sendSuccess(res, 200, 'Damage reports retrieved successfully', {
            reports,
            pagination: {
                currentPage: page,
                totalPages,
                totalItems: totalCount,
                itemsPerPage: limit
            }
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to get damage reports', error);
    }
});

/**
 * @desc    Get single damage report by ID
 * @route   GET /api/admin/damage-reports/:reportId
 * @access  Private (Admin)
 */
exports.getDamageReportById = asyncHandler(async (req, res) => {
    try {
        const report = await DamageReport.findById(req.params.reportId)
            .populate('booking', 'bookingNumber status startDate endDate pricing')
            .populate('vehicle', 'make model year registrationNumber images')
            .populate('customer', 'firstName lastName email phone')
            .populate('owner', 'firstName lastName companyName email phone')
            .populate('dispute.adminReview.reviewedBy', 'firstName lastName email');

        if (!report) {
            return sendError(res, 404, 'Damage report not found');
        }

        sendSuccess(res, 200, 'Damage report retrieved successfully', report);
    } catch (error) {
        return sendError(res, 500, 'Failed to get damage report', error);
    }
});

/**
 * @desc    Review and approve/reject damage report
 * @route   PATCH /api/admin/damage-reports/:reportId/review
 * @access  Private (Admin)
 * 
 * Expected body:
 * {
 *   "status": "resolved" | "disputed",
 *   "finalCost": 5000,
 *   "chargedTo": "customer" | "owner" | "insurance" | "none",
 *   "resolutionNotes": "Cost approved..."
 * }
 */
exports.reviewDamageReport = asyncHandler(async (req, res) => {
    const { status, finalCost, chargedTo, resolutionNotes } = req.body;

    try {
        if (!status || !['resolved', 'disputed'].includes(status)) {
            return sendError(res, 400, 'Valid status is required: "resolved" or "disputed"');
        }

        const report = await DamageReport.findById(req.params.reportId);

        if (!report) {
            return sendError(res, 404, 'Damage report not found');
        }

        // Update report
        report.status = status;
        if (status === 'resolved') {
            report.resolution = {
                resolvedBy: req.user._id,
                resolvedByModel: 'Admin',
                resolvedAt: new Date(),
                finalCost: finalCost || 0,
                chargedTo: chargedTo || 'undetermined',
                paymentStatus: 'pending',
                resolutionNotes: resolutionNotes || ''
            };
        } else if (status === 'disputed') {
            report.dispute.adminReview = {
                reviewedBy: req.user._id,
                reviewedAt: new Date(),
                decision: 'under_review',
                notes: resolutionNotes || ''
            };
        }

        await report.save();

        // Notify involved parties
        const customer = report.customer;
        const owner = report.owner;

        if (status === 'resolved') {
            await notificationService.createNotification(
                customer._id,
                'User',
                'damage_report_ready',
                'Damage Report Resolution',
                `Your damage report has been reviewed. Amount charged: ${finalCost || 'TBD'}`,
                { priority: 'high', relatedEntity: { entityType: 'damage_report', entityId: report._id } }
            );

            await notificationService.createNotification(
                owner._id,
                'Owner',
                'damage_report_ready',
                'Damage Report Resolution',
                `Damage report has been resolved. Final cost: ${finalCost || 'TBD'}`,
                { priority: 'high', relatedEntity: { entityType: 'damage_report', entityId: report._id } }
            );
        }

        sendSuccess(res, 200, 'Damage report reviewed successfully', {
            reportId: report._id,
            status: report.status,
            resolution: report.resolution,
            dispute: report.dispute
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to review damage report', error);
    }
});

/**
 * @desc    Handle damage report dispute decision
 * @route   PATCH /api/admin/damage-reports/:reportId/dispute-decision
 * @access  Private (Admin)
 * 
 * Expected body:
 * {
 *   "decision": "upheld" | "overturned" | "partial",
 *   "notes": "Decision explanation..."
 * }
 */
exports.handleDisputeDecision = asyncHandler(async (req, res) => {
    const { decision, notes } = req.body;

    try {
        if (!decision || !['upheld', 'overturned', 'partial'].includes(decision)) {
            return sendError(res, 400, 'Valid decision is required: "upheld", "overturned", or "partial"');
        }

        const report = await DamageReport.findById(req.params.reportId);

        if (!report) {
            return sendError(res, 404, 'Damage report not found');
        }

        if (!report.dispute.isDisputed) {
            return sendError(res, 400, 'This report is not disputed');
        }

        // Update dispute resolution
        report.dispute.adminReview = {
            reviewedBy: req.user._id,
            reviewedAt: new Date(),
            decision,
            notes: notes || ''
        };
        report.status = 'resolved';

        await report.save();

        // Notify parties about dispute decision
        const customer = report.customer;
        const owner = report.owner;

        const messageToCustomer = `Dispute decision: ${decision}. ${notes || ''}`;
        const messageToOwner = `Dispute decision: ${decision}. ${notes || ''}`;

        await notificationService.createNotification(
            customer._id,
            'User',
            'damage_report_ready',
            'Dispute Decision',
            messageToCustomer,
            { priority: 'high' }
        );

        await notificationService.createNotification(
            owner._id,
            'Owner',
            'damage_report_ready',
            'Dispute Decision',
            messageToOwner,
            { priority: 'high' }
        );

        sendSuccess(res, 200, 'Dispute decision recorded successfully', {
            reportId: report._id,
            decision,
            status: report.status
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to handle dispute decision', error);
    }
});
