const Notification = require('../models/Notification');

// @route GET /api/users/notifications
exports.listMyNotifications = async (req, res) => {
    try {
        const items = await Notification.find({
            'recipient.id': req.user.id,
            'recipient.model': 'User'
        })
            .sort({ createdAt: -1 })
            .limit(100)
            .lean();

        res.json({ success: true, data: { notifications: items } });
    } catch (e) {
        res.status(500).json({ success: false, message: e.message });
    }
};

// @route PATCH /api/users/notifications/:id/read
exports.markNotificationRead = async (req, res) => {
    try {
        const updated = await Notification.findOneAndUpdate(
            { _id: req.params.id, 'recipient.id': req.user.id },
            { isRead: true, readAt: new Date() },
            { new: true }
        );
        if (!updated) {
            return res.status(404).json({ success: false, message: 'Notification not found' });
        }
        res.json({ success: true, data: { notification: updated } });
    } catch (e) {
        res.status(500).json({ success: false, message: e.message });
    }
};

// @route POST /api/users/notifications/read-all
exports.markAllNotificationsRead = async (req, res) => {
    try {
        await Notification.updateMany(
            { 'recipient.id': req.user.id, isRead: false },
            { isRead: true, readAt: new Date() }
        );
        res.json({ success: true, message: 'All marked read' });
    } catch (e) {
        res.status(500).json({ success: false, message: e.message });
    }
};

// @route DELETE /api/users/notifications/:id
exports.deleteNotification = async (req, res) => {
    try {
        const result = await Notification.deleteOne({
            _id: req.params.id,
            'recipient.id': req.user.id
        });
        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, message: 'Notification not found' });
        }
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ success: false, message: e.message });
    }
};
