/**
 * FAVORITES CONTROLLER
 * 
 * Handles user favorite vehicles functionality
 * Allows customers to bookmark/favorite vehicles for quick access
 */

const { User, Vehicle } = require('../models');
const { sendSuccess, sendError, asyncHandler } = require('../services/responseService');

// ==================== FAVORITES MANAGEMENT ====================

/**
 * @desc    Add vehicle to favorites
 * @route   POST /api/users/favorites
 * @access  Private (Customer)
 * 
 * Expected body:
 * {
 *   "vehicleId": "vehicle_object_id"
 * }
 */
exports.addToFavorites = asyncHandler(async (req, res) => {
    const { vehicleId } = req.body;

    try {
        if (!vehicleId) {
            return sendError(res, 400, 'Vehicle ID is required');
        }

        // Check if vehicle exists
        const vehicle = await Vehicle.findById(vehicleId);
        if (!vehicle) {
            return sendError(res, 404, 'Vehicle not found');
        }

        // Get user
        const user = await User.findById(req.user._id);

        // Check if vehicle is already in favorites
        const alreadyFavorited = user.favoriteVehicles.some(
            fav => fav.vehicle.toString() === vehicleId.toString()
        );

        if (alreadyFavorited) {
            return sendError(res, 400, 'Vehicle is already in your favorites');
        }

        // Add to favorites
        user.favoriteVehicles.push({
            vehicle: vehicleId,
            addedAt: new Date()
        });

        await user.save();

        sendSuccess(res, 201, 'Vehicle added to favorites', {
            favoriteCount: user.favoriteVehicles.length,
            vehicleId
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to add to favorites', error);
    }
});

/**
 * @desc    Remove vehicle from favorites
 * @route   DELETE /api/users/favorites/:vehicleId
 * @access  Private (Customer)
 */
exports.removeFromFavorites = asyncHandler(async (req, res) => {
    const { vehicleId } = req.params;

    try {
        const user = await User.findById(req.user._id);

        // Check if vehicle is in favorites
        const isFavorited = user.favoriteVehicles.some(
            fav => fav.vehicle.toString() === vehicleId.toString()
        );

        if (!isFavorited) {
            return sendError(res, 400, 'Vehicle is not in your favorites');
        }

        // Remove from favorites
        user.favoriteVehicles = user.favoriteVehicles.filter(
            fav => fav.vehicle.toString() !== vehicleId.toString()
        );

        await user.save();

        sendSuccess(res, 200, 'Vehicle removed from favorites', {
            favoriteCount: user.favoriteVehicles.length,
            vehicleId
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to remove from favorites', error);
    }
});

/**
 * @desc    Get user's favorite vehicles
 * @route   GET /api/users/favorites
 * @access  Private (Customer)
 * 
 * Query params:
 * - page: Page number (default: 1)
 * - limit: Items per page (default: 10)
 * - sortBy: 'addedAt' | 'price' (default: 'addedAt')
 * - sortOrder: 'asc' | 'desc' (default: 'desc')
 */
exports.getFavorites = asyncHandler(async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        const user = await User.findById(req.user._id)
            .populate({
                path: 'favoriteVehicles.vehicle',
                select: 'make model year category pricing images rating reviewCount availability',
                populate: { path: 'owner', select: 'companyName rating' }
            });

        if (!user) {
            return sendError(res, 404, 'User not found');
        }

        // Sort favorites
        let favorites = user.favoriteVehicles;
        const sortBy = req.query.sortBy || 'addedAt';
        const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;

        if (sortBy === 'addedAt') {
            favorites.sort((a, b) => (new Date(b.addedAt) - new Date(a.addedAt)) * sortOrder);
        } else if (sortBy === 'price') {
            favorites.sort((a, b) => {
                const priceA = a.vehicle.pricing?.perDay || 0;
                const priceB = b.vehicle.pricing?.perDay || 0;
                return (priceB - priceA) * sortOrder;
            });
        }

        // Paginate
        const paginatedFavorites = favorites.slice(skip, skip + limit);
        const totalPages = Math.ceil(favorites.length / limit);

        sendSuccess(res, 200, 'Favorite vehicles retrieved successfully', {
            favorites: paginatedFavorites,
            pagination: {
                currentPage: page,
                totalPages,
                totalItems: favorites.length,
                itemsPerPage: limit
            }
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to get favorites', error);
    }
});

/**
 * @desc    Check if vehicle is favorited
 * @route   GET /api/users/favorites/check/:vehicleId
 * @access  Private (Customer)
 */
exports.checkIsFavorited = asyncHandler(async (req, res) => {
    const { vehicleId } = req.params;

    try {
        const user = await User.findById(req.user._id);

        const isFavorited = user.favoriteVehicles.some(
            fav => fav.vehicle.toString() === vehicleId.toString()
        );

        sendSuccess(res, 200, 'Favorite status retrieved', {
            vehicleId,
            isFavorited
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to check favorite status', error);
    }
});

/**
 * @desc    Clear all favorites
 * @route   DELETE /api/users/favorites
 * @access  Private (Customer)
 */
exports.clearAllFavorites = asyncHandler(async (req, res) => {
    try {
        const user = await User.findByIdAndUpdate(
            req.user._id,
            { favoriteVehicles: [] },
            { new: true }
        );

        sendSuccess(res, 200, 'All favorites cleared', {
            favoriteCount: 0
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to clear favorites', error);
    }
});

/**
 * @desc    Get favorite count for user
 * @route   GET /api/users/favorites/count
 * @access  Private (Customer)
 */
exports.getFavoriteCount = asyncHandler(async (req, res) => {
    try {
        const user = await User.findById(req.user._id);

        sendSuccess(res, 200, 'Favorite count retrieved', {
            count: user.favoriteVehicles.length
        });
    } catch (error) {
        return sendError(res, 500, 'Failed to get favorite count', error);
    }
});
