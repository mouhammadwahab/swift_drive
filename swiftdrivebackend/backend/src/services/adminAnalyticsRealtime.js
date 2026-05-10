const { getIO } = require('../config/socket');

/**
 * Notify connected admin dashboards to refetch analytics (debounced on client).
 * Safe to call when Socket.IO is not initialized (e.g. tests).
 */
function notifyAdminAnalyticsChanged() {
    try {
        const io = getIO();
        io.to('admin:analytics').emit('sales_changed', { at: Date.now() });
    } catch {
        // ignore
    }
}

module.exports = { notifyAdminAnalyticsChanged };
