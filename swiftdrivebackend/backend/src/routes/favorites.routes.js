const express = require('express');
const router = express.Router();
const {
    addToFavorites,
    removeFromFavorites,
    getFavorites,
    checkIsFavorited,
    clearAllFavorites,
    getFavoriteCount
} = require('../controllers/favorites.controller');
const { protect } = require('../middlewares/auth');

/**
 * FAVORITES ROUTES
 * 
 * Base URL: /api/users/favorites
 * All routes require customer authentication
 */

router.use(protect);

/**
 * Add vehicle to favorites
 * @route POST /api/users/favorites
 * @body { "vehicleId": "vehicle_id" }
 * @access Private (Customer)
 */
router.post('/', addToFavorites);

/**
 * Get user's favorite vehicles (paginated)
 * @route GET /api/users/favorites
 * @query page, limit, sortBy, sortOrder
 * @access Private (Customer)
 */
router.get('/', getFavorites);

/**
 * Get favorite count
 * @route GET /api/users/favorites/count
 * @access Private (Customer)
 */
router.get('/count', getFavoriteCount);

/**
 * Check if vehicle is favorited
 * @route GET /api/users/favorites/check/:vehicleId
 * @access Private (Customer)
 */
router.get('/check/:vehicleId', checkIsFavorited);

/**
 * Remove vehicle from favorites
 * @route DELETE /api/users/favorites/:vehicleId
 * @access Private (Customer)
 */
router.delete('/:vehicleId', removeFromFavorites);

/**
 * Clear all favorites
 * @route DELETE /api/users/favorites
 * @access Private (Customer)
 * NOTE: Delete after GET to avoid route conflicts
 */
router.delete('/', clearAllFavorites);

module.exports = router;
