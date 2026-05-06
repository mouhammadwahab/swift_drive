const mongoose = require('mongoose');
const { Payment } = require('../../models');
const { parseDateRange, getGroupUnit } = require('../../utils/analyticsRange');
const {
    getServiceProviderSalesDetail,
    getPlatformSalesOverview: aggregatePlatformSalesOverview
} = require('../../services/analytics/paymentAggregates');

// @desc    List service providers sales (summary table for admin)
// @route   GET /api/admin/analytics/service-providers/sales
// @access  Private (Admin)
exports.getServiceProvidersSales = async (req, res) => {
    try {
        const { error, startDate, endDate } = parseDateRange(req);
        if (error) {
            return res.status(400).json({ success: false, message: error });
        }

        const pipeline = [
            {
                $match: {
                    status: 'completed',
                    createdAt: { $gte: startDate, $lte: endDate }
                }
            },
            {
                $group: {
                    _id: '$owner',
                    paymentsCount: { $sum: 1 },
                    grossCollected: { $sum: '$amount' },
                    rentalRevenue: { $sum: '$breakdown.rentalAmount' },
                    securityDeposits: { $sum: '$breakdown.securityDeposit' },
                    taxes: { $sum: '$breakdown.tax' },
                    serviceFees: { $sum: '$breakdown.serviceFee' },
                    discounts: { $sum: '$breakdown.discount' },
                    damageCharges: { $sum: '$breakdown.damageCharges' },
                    lateFees: { $sum: '$breakdown.lateFees' }
                }
            },
            { $sort: { rentalRevenue: -1 } },
            {
                $lookup: {
                    from: 'serviceproviders',
                    localField: '_id',
                    foreignField: '_id',
                    as: 'provider'
                }
            },
            { $unwind: { path: '$provider', preserveNullAndEmptyArrays: true } },
            {
                $project: {
                    _id: 0,
                    serviceProviderId: '$_id',
                    companyName: '$provider.companyName',
                    email: '$provider.email',
                    verificationStatus: '$provider.verification.status',
                    agreementStatus: '$provider.agreement.status',
                    paymentsCount: 1,
                    grossCollected: 1,
                    rentalRevenue: 1,
                    securityDeposits: 1,
                    taxes: 1,
                    serviceFees: 1,
                    discounts: 1,
                    damageCharges: 1,
                    lateFees: 1
                }
            }
        ];

        const rows = await Payment.aggregate(pipeline);

        res.status(200).json({
            success: true,
            data: {
                range: { startDate, endDate },
                rows
            }
        });
    } catch (error) {
        console.error('Get providers sales error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch sales analytics',
            error: error.message
        });
    }
};

// @desc    Platform-wide sales summary + timeseries
// @route   GET /api/admin/analytics/sales/overview
// @access  Private (Admin)
exports.getPlatformSalesOverview = async (req, res) => {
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

        const { summary, series } = await aggregatePlatformSalesOverview(startDate, endDate, groupUnit);

        res.status(200).json({
            success: true,
            data: {
                range: { startDate, endDate },
                summary,
                series
            }
        });
    } catch (error) {
        console.error('Platform sales overview error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch platform sales overview',
            error: error.message
        });
    }
};

// @desc    Service provider sales summary + timeseries (for graphs)
// @route   GET /api/admin/analytics/service-providers/:id/sales
// @access  Private (Admin)
exports.getServiceProviderSales = async (req, res) => {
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

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid service provider id'
            });
        }

        const serviceProviderId = new mongoose.Types.ObjectId(req.params.id);

        const detail = await getServiceProviderSalesDetail(serviceProviderId, startDate, endDate, groupUnit);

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
    } catch (error) {
        console.error('Get provider sales error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch service provider sales',
            error: error.message
        });
    }
};
