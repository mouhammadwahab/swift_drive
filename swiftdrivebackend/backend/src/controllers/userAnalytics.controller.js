const { parseDateRange, getGroupUnit } = require('../utils/analyticsRange');
const { getCustomerSpendingDetail } = require('../services/analytics/paymentAggregates');

/**
 * @route GET /api/users/analytics/spending
 */
exports.getCustomerSpending = async (req, res) => {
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

        const { summary, series } = await getCustomerSpendingDetail(req.user._id, startDate, endDate, groupUnit);

        res.status(200).json({
            success: true,
            data: {
                range: { startDate, endDate },
                summary,
                series
            }
        });
    } catch (err) {
        console.error('Customer spending analytics error:', err);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch spending analytics',
            error: err.message
        });
    }
};
