const User = require('../models/User');
const Vehicle = require('../models/Vehicle');

// @route GET /api/users/favorites
exports.getFavorites = async (req, res) => {
    try {
        const user = await User.findById(req.user._id)
            .populate({
                path: 'favoriteVehicles',
                select: 'make model year category images pricing availability stats rating'
            })
            .lean();
        const list = user?.favoriteVehicles ?? [];
        res.json({ success: true, data: { vehicles: list } });
    } catch (e) {
        res.status(500).json({ success: false, message: e.message });
    }
};

// @route POST /api/users/favorites/:vehicleId
exports.addFavorite = async (req, res) => {
    try {
        const { vehicleId } = req.params;
        const exists = await Vehicle.exists({ _id: vehicleId });
        if (!exists) {
            return res.status(404).json({ success: false, message: 'Vehicle not found' });
        }
        await User.findByIdAndUpdate(req.user._id, {
            $addToSet: { favoriteVehicles: vehicleId }
        });
        res.json({ success: true, message: 'Saved' });
    } catch (e) {
        res.status(500).json({ success: false, message: e.message });
    }
};

// @route DELETE /api/users/favorites/:vehicleId
exports.removeFavorite = async (req, res) => {
    try {
        const { vehicleId } = req.params;
        await User.findByIdAndUpdate(req.user._id, {
            $pull: { favoriteVehicles: vehicleId }
        });
        res.json({ success: true, message: 'Removed' });
    } catch (e) {
        res.status(500).json({ success: false, message: e.message });
    }
};
