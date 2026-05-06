const { Vehicle, ServiceProvider } = require('../models');
const { uploadVehicleImages, extractPublicId, deleteImage } = require('../config/cloudinary');
const { sendSuccess, sendError, asyncHandler } = require('../services/responseService');
const { invalidateUserSession } = require('../services/authService');

function parseMultipartNested(body) {
    const out = { ...(body || {}) };
    const maybeJson = (v) => {
        if (typeof v !== 'string') return v;
        const t = v.trim();
        if (!t.startsWith('{') && !t.startsWith('[')) return v;
        try {
            return JSON.parse(v);
        } catch {
            return v;
        }
    };
    ['specifications', 'pricing', 'location', 'condition', 'insurance', 'availability', 'features'].forEach((k) => {
        if (out[k] != null) out[k] = maybeJson(out[k]);
    });
    return out;
}

// @desc    Add new vehicle
// @route   POST /api/service-providers/vehicles
// @access  Private (Service Provider)
exports.addVehicle = asyncHandler(async (req, res) => {
    const b = parseMultipartNested(req.body);
    const vehicleData = {
        ...b,
        owner: req.user._id,
        approvalStatus: 'pending'
    };

    try {
        // Validate required fields
        if (!b.make || !b.model || !b.year) {
            return sendError(res, 400, 'Make, model, and year are required');
        }

        if (typeof vehicleData.category === 'string') {
            vehicleData.category = vehicleData.category.trim().toLowerCase();
        }

        vehicleData.pricing = vehicleData.pricing || {};
        const perDay = parseFloat(vehicleData.pricing.perDay);
        if (!Number.isFinite(perDay) && b.pricingPerDay != null) {
            vehicleData.pricing.perDay = parseFloat(b.pricingPerDay);
        }
        if (vehicleData.pricing.securityDeposit == null && vehicleData.pricing.perDay != null) {
            vehicleData.pricing.securityDeposit = Math.max(
                0,
                Math.round(Number(vehicleData.pricing.perDay) * 0.25)
            );
        }
        if (!vehicleData.pricing.currency) {
            vehicleData.pricing.currency = process.env.DEFAULT_PRICING_CURRENCY || 'PKR';
        }

        vehicleData.location = vehicleData.location || {};
        if (!vehicleData.location.country) {
            vehicleData.location.country = b.country || process.env.DEFAULT_VEHICLE_COUNTRY || 'Pakistan';
        }

        vehicleData.condition = vehicleData.condition || {};
        if (vehicleData.condition.currentMileage == null) {
            vehicleData.condition.currentMileage =
                b.currentMileage != null ? Number(b.currentMileage) : 0;
        }

        const defaultInsExpiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
        vehicleData.insurance = vehicleData.insurance || {};
        if (!vehicleData.insurance.expiryDate) {
            vehicleData.insurance.expiryDate = defaultInsExpiry;
        }

        if (vehicleData.acceptsDriver === undefined && b.acceptsDriver !== undefined) {
            vehicleData.acceptsDriver = b.acceptsDriver === true || b.acceptsDriver === 'true';
        }
        if (vehicleData.acceptsCashSettlement === undefined && b.acceptsCashSettlement !== undefined) {
            vehicleData.acceptsCashSettlement =
                b.acceptsCashSettlement === true || b.acceptsCashSettlement === 'true';
        }

        // Create vehicle first
        const vehicle = await Vehicle.create(vehicleData);

        // If images were uploaded, add them to the vehicle
        if (req.files && req.files.length > 0) {
            try {
                // Upload images to Cloudinary
                const uploadedImages = await uploadVehicleImages(
                    req.files.map(file => file.buffer),
                    vehicle._id.toString()
                );

                // Format images for database
                const imagesToAdd = uploadedImages.map((img, index) => ({
                    url: img.url,
                    isPrimary: index === 0, // First image is primary
                    uploadedAt: img.uploadedAt
                }));

                vehicle.images = imagesToAdd;
                await vehicle.save();
            } catch (uploadError) {
                console.error('Image upload error:', uploadError);
                // Vehicle created but image upload failed - continue with warning
            }
        }

        // Update service provider's fleet
        await ServiceProvider.findByIdAndUpdate(req.user._id, {
            $push: { 'fleet.vehicles': vehicle._id },
            $inc: { 'fleet.totalVehicles': 1 }
        });

        sendSuccess(res, 201, 'Vehicle added successfully. Pending admin approval.', {
            vehicle,
            imagesUploaded: vehicle.images.length
        });
    } catch (error) {
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return sendError(res, 400, 'Validation failed', messages);
        }
        return sendError(res, 400, 'Failed to add vehicle', error);
    }
});

// @desc    Get all vehicles of service provider (with pagination, filters, sorting)
// @route   GET /api/service-providers/vehicles
// @access  Private (Service Provider)
exports.getVehicles = asyncHandler(async (req, res) => {
    try {
        // Pagination
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        // Build query
        const query = { owner: req.user._id };

        // Filters
        if (req.query.status) {
            query['availability.status'] = req.query.status;
        }
        if (req.query.approvalStatus) {
            query.approvalStatus = req.query.approvalStatus;
        }
        if (req.query.category) {
            query.category = req.query.category;
        }
        if (req.query.make) {
            query.make = new RegExp(req.query.make, 'i');
        }
        if (req.query.model) {
            query.model = new RegExp(req.query.model, 'i');
        }
        if (req.query.year) {
            query.year = parseInt(req.query.year);
        }
        if (req.query.isActive !== undefined) {
            query.isActive = req.query.isActive === 'true';
        }

        // Price range filter
        if (req.query.minPrice || req.query.maxPrice) {
            query['pricing.perDay'] = {};
            if (req.query.minPrice) {
                query['pricing.perDay'].$gte = parseFloat(req.query.minPrice);
            }
            if (req.query.maxPrice) {
                query['pricing.perDay'].$lte = parseFloat(req.query.maxPrice);
            }
        }

        // Search query (make, model, registration)
        if (req.query.search) {
            query.$or = [
                { make: new RegExp(req.query.search, 'i') },
                { model: new RegExp(req.query.search, 'i') },
                { registrationNumber: new RegExp(req.query.search, 'i') }
            ];
        }

        // Sorting
        let sortOptions = {};
        if (req.query.sortBy) {
            const sortField = req.query.sortBy;
            const sortOrder = req.query.sortOrder === 'desc' ? -1 : 1;
            sortOptions[sortField] = sortOrder;
        } else {
            sortOptions = { createdAt: -1 }; // Default: newest first
        }

        // Execute query with pagination
        const [vehicles, totalVehicles] = await Promise.all([
            Vehicle.find(query)
                .sort(sortOptions)
                .skip(skip)
                .limit(limit)
                .select('-__v')
                .lean(),
            Vehicle.countDocuments(query)
        ]);

        // Calculate pagination metadata
        const totalPages = Math.ceil(totalVehicles / limit);
        const hasNextPage = page < totalPages;
        const hasPrevPage = page > 1;

        sendSuccess(res, 200, 'Vehicles retrieved successfully', {
            vehicles,
            pagination: {
                currentPage: page,
                totalPages,
                totalItems: totalVehicles,
                itemsPerPage: limit,
                hasNextPage,
                hasPrevPage
            }
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to get vehicles', error);
    }
});

// @desc    Get single vehicle by ID
// @route   GET /api/service-providers/vehicles/:id
// @access  Private (Service Provider)
exports.getVehicleById = asyncHandler(async (req, res) => {
    try {
        const vehicle = await Vehicle.findOne({
            _id: req.params.id,
            owner: req.user._id
        });

        if (!vehicle) {
            return sendError(res, 404, 'Vehicle not found');
        }

        sendSuccess(res, 200, 'Vehicle retrieved successfully', vehicle);
    } catch (error) {
        return sendError(res, 500, 'Failed to get vehicle', error);
    }
});

// @desc    Update vehicle
// @route   PUT /api/service-providers/vehicles/:id
// @access  Private (Service Provider)
exports.updateVehicle = asyncHandler(async (req, res) => {
    try {
        const vehicle = await Vehicle.findOne({
            _id: req.params.id,
            owner: req.user._id
        });

        if (!vehicle) {
            return sendError(res, 404, 'Vehicle not found');
        }

        // Don't allow updating certain fields
        delete req.body.owner;
        delete req.body.approvalStatus;
        delete req.body.approvedBy;

        // Any edit requires admin re-approval before showing in marketplace again.
        const updateData = {
            ...req.body,
            approvalStatus: 'pending',
            approvedBy: undefined,
            approvedAt: undefined,
            rejectionReason: undefined
        };

        const updatedVehicle = await Vehicle.findByIdAndUpdate(req.params.id, updateData, {
            new: true,
            runValidators: true
        });

        sendSuccess(res, 200, 'Vehicle updated successfully', updatedVehicle);
    } catch (error) {
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return sendError(res, 400, 'Validation failed', messages);
        }
        return sendError(res, 400, 'Failed to update vehicle', error);
    }
});

// @desc    Delete vehicle
// @route   DELETE /api/service-providers/vehicles/:id
// @access  Private (Service Provider)
exports.deleteVehicle = asyncHandler(async (req, res) => {
    try {
        const vehicle = await Vehicle.findOne({
            _id: req.params.id,
            owner: req.user._id
        });

        if (!vehicle) {
            return sendError(res, 404, 'Vehicle not found');
        }

        // Soft delete - set isActive to false
        vehicle.isActive = false;
        await vehicle.save();

        // Update service provider's fleet count
        await ServiceProvider.findByIdAndUpdate(req.user._id, {
            $pull: { 'fleet.vehicles': vehicle._id },
            $inc: { 
                'fleet.totalVehicles': -1,
                'fleet.activeVehicles': vehicle.availability.status === 'available' ? -1 : 0
            }
        });

        sendSuccess(res, 200, 'Vehicle deleted successfully');
    } catch (error) {
        return sendError(res, 500, 'Failed to delete vehicle', error);
    }
});

// @desc    Update vehicle availability
// @route   PATCH /api/service-providers/vehicles/:id/availability
// @access  Private (Service Provider)
exports.updateAvailability = asyncHandler(async (req, res) => {
    try {
        const { status, availableFrom, availableUntil } = req.body;

        const vehicle = await Vehicle.findOne({
            _id: req.params.id,
            owner: req.user._id
        });

        if (!vehicle) {
            return sendError(res, 404, 'Vehicle not found');
        }

        const updateData = {};
        if (status) updateData['availability.status'] = status;
        if (availableFrom) updateData['availability.availableFrom'] = availableFrom;
        if (availableUntil) updateData['availability.availableUntil'] = availableUntil;

        const updatedVehicle = await Vehicle.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true }
        );

        sendSuccess(res, 200, 'Vehicle availability updated successfully', {
            availability: updatedVehicle.availability
        });
    } catch (error) {
        return sendError(res, 400, 'Failed to update availability', error);
    }
});

// @desc    Update vehicle pricing
// @route   PATCH /api/service-providers/vehicles/:id/pricing
// @access  Private (Service Provider)
exports.updatePricing = asyncHandler(async (req, res) => {
    try {
        const vehicle = await Vehicle.findOne({
            _id: req.params.id,
            owner: req.user._id
        });

        if (!vehicle) {
            return sendError(res, 404, 'Vehicle not found');
        }

        const updatedVehicle = await Vehicle.findByIdAndUpdate(
            req.params.id,
            { pricing: { ...vehicle.pricing, ...req.body } },
            { new: true, runValidators: true }
        );

        sendSuccess(res, 200, 'Vehicle pricing updated successfully', {
            pricing: updatedVehicle.pricing
        });
    } catch (error) {
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return sendError(res, 400, 'Validation failed', messages);
        }
        return sendError(res, 400, 'Failed to update pricing', error);
    }
});

// @desc    Add vehicle images (with Cloudinary upload)
// @route   POST /api/service-providers/vehicles/:id/images
// @access  Private (Service Provider)
exports.addImages = async (req, res) => {
    try {
        const vehicle = await Vehicle.findOne({
            _id: req.params.id,
            owner: req.serviceProvider._id
        });

        if (!vehicle) {
            return res.status(404).json({
                success: false,
                message: 'Vehicle not found'
            });
        }

        // Check if files were uploaded
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Please upload at least one image'
            });
        }

        // Upload images to Cloudinary
        const uploadedImages = await uploadVehicleImages(
            req.files.map(file => file.buffer),
            vehicle._id.toString()
        );

        // Format images for database
        const imagesToAdd = uploadedImages.map((img, index) => ({
            url: img.url,
            isPrimary: index === 0 && vehicle.images.length === 0, // First image is primary if no images exist
            uploadedAt: img.uploadedAt
        }));

        // If first image, set as primary
        if (vehicle.images.length === 0 && imagesToAdd.length > 0) {
            imagesToAdd[0].isPrimary = true;
        }

        vehicle.images.push(...imagesToAdd);
        await vehicle.save();

        res.status(200).json({
            success: true,
            message: `${uploadedImages.length} image(s) uploaded successfully`,
            data: vehicle.images
        });
    } catch (error) {
        console.error('Add images error:', error);
        res.status(400).json({
            success: false,
            message: 'Failed to add images',
            error: error.message
        });
    }
};

// @desc    Delete vehicle image (with Cloudinary deletion)
// @route   DELETE /api/service-providers/vehicles/:id/images/:imageId
// @access  Private (Service Provider)
exports.deleteImage = async (req, res) => {
    try {
        const vehicle = await Vehicle.findOne({
            _id: req.params.id,
            owner: req.serviceProvider._id
        });

        if (!vehicle) {
            return res.status(404).json({
                success: false,
                message: 'Vehicle not found'
            });
        }

        // Find the image to delete
        const imageToDelete = vehicle.images.find(
            img => img._id.toString() === req.params.imageId
        );

        if (!imageToDelete) {
            return res.status(404).json({
                success: false,
                message: 'Image not found'
            });
        }

        // Extract public_id from Cloudinary URL and delete from Cloudinary
        const publicId = extractPublicId(imageToDelete.url);
        if (publicId) {
            try {
                await deleteImage(publicId);
            } catch (cloudinaryError) {
                console.error('Cloudinary deletion error:', cloudinaryError);
                // Continue with database deletion even if Cloudinary fails
            }
        }

        // Remove image from database
        vehicle.images = vehicle.images.filter(
            img => img._id.toString() !== req.params.imageId
        );

        // If deleted image was primary, set first image as primary
        if (imageToDelete.isPrimary && vehicle.images.length > 0) {
            vehicle.images[0].isPrimary = true;
        }

        await vehicle.save();

        res.status(200).json({
            success: true,
            message: 'Image deleted successfully',
            data: vehicle.images
        });
    } catch (error) {
        console.error('Delete image error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete image',
            error: error.message
        });
    }
};

// @desc    Get vehicle statistics
// @route   GET /api/service-providers/vehicles/:id/statistics
// @access  Private (Service Provider)
exports.getVehicleStatistics = async (req, res) => {
    try {
        const vehicle = await Vehicle.findOne({
            _id: req.params.id,
            owner: req.serviceProvider._id
        }).select('stats rating');

        if (!vehicle) {
            return res.status(404).json({
                success: false,
                message: 'Vehicle not found'
            });
        }

        res.status(200).json({
            success: true,
            data: {
                statistics: vehicle.stats,
                rating: vehicle.rating
            }
        });
    } catch (error) {
        console.error('Get vehicle statistics error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get vehicle statistics',
            error: error.message
        });
    }
};

// @desc    Get fleet summary
// @route   GET /api/service-providers/vehicles/summary
// @access  Private (Service Provider)
exports.getFleetSummary = async (req, res) => {
    try {
        const summary = await Vehicle.aggregate([
            { $match: { owner: req.serviceProvider._id, isActive: true } },
            {
                $group: {
                    _id: null,
                    totalVehicles: { $sum: 1 },
                    available: {
                        $sum: {
                            $cond: [{ $eq: ['$availability.status', 'available'] }, 1, 0]
                        }
                    },
                    booked: {
                        $sum: {
                            $cond: [{ $eq: ['$availability.status', 'booked'] }, 1, 0]
                        }
                    },
                    maintenance: {
                        $sum: {
                            $cond: [{ $eq: ['$availability.status', 'maintenance'] }, 1, 0]
                        }
                    },
                    approved: {
                        $sum: {
                            $cond: [{ $eq: ['$approvalStatus', 'approved'] }, 1, 0]
                        }
                    },
                    pending: {
                        $sum: {
                            $cond: [{ $eq: ['$approvalStatus', 'pending'] }, 1, 0]
                        }
                    },
                    rejected: {
                        $sum: {
                            $cond: [{ $eq: ['$approvalStatus', 'rejected'] }, 1, 0]
                        }
                    },
                    totalRevenue: { $sum: '$stats.totalRevenue' },
                    totalBookings: { $sum: '$stats.totalBookings' },
                    averageRating: { $avg: '$rating.average' }
                }
            }
        ]);

        // Get category breakdown
        const categoryBreakdown = await Vehicle.aggregate([
            { $match: { owner: req.serviceProvider._id, isActive: true } },
            {
                $group: {
                    _id: '$category',
                    count: { $sum: 1 },
                    avgRating: { $avg: '$rating.average' }
                }
            },
            { $sort: { count: -1 } }
        ]);

        res.status(200).json({
            success: true,
            data: {
                summary: summary[0] || {
                    totalVehicles: 0,
                    available: 0,
                    booked: 0,
                    maintenance: 0,
                    approved: 0,
                    pending: 0,
                    rejected: 0,
                    totalRevenue: 0,
                    totalBookings: 0,
                    averageRating: 0
                },
                categoryBreakdown
            }
        });
    } catch (error) {
        console.error('Get fleet summary error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get fleet summary',
            error: error.message
        });
    }
};
