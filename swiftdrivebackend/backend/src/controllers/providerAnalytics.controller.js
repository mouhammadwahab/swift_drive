const { parseDateRange, getGroupUnit } = require('../utils/analyticsRange');
const { getServiceProviderSalesDetail } = require('../services/analytics/paymentAggregates');

/**
 * @route GET /api/service-providers/analytics/sales
 */
exports.getMySalesAnalytics = async (req, res) => {
    try {
        const { error, startDate, endDate } = parseDateRange(req);
        if (error) {
            return res.status(400).json({ success: false, message: error });
        }

        const groupUnit = getGroupUnit(req.query.groupBy);
        if (!groupUnit) {
            return res.status(400).json({
                success: false,
                message: "Invalid groupBy. Use 'day', 'week', or 'month'"
            });
        }

        const detail = await getServiceProviderSalesDetail(req.serviceProvider._id, startDate, endDate, groupUnit);

        if (detail.notFound) {
            return res.status(404).json({
                success: false,
                message: 'Service provider not found'
            });
        }

        res.status(200).json({
            success: true,
            data: {
                range: { startDate, endDate },
                provider: detail.provider,
                summary: detail.summary,
                series: detail.series
            }
        });
    } catch (err) {
        console.error('Provider sales analytics error:', err);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch sales analytics',
            error: err.message
        });
    }
};
