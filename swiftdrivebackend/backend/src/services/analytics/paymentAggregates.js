const mongoose = require('mongoose');
const { Payment, Booking, ServiceProvider } = require('../../models');

const paymentSummaryGroup = {
    _id: null,
    paymentsCount: { $sum: 1 },
    grossCollected: { $sum: '$amount' },
    rentalRevenue: { $sum: '$breakdown.rentalAmount' },
    securityDeposits: { $sum: '$breakdown.securityDeposit' },
    taxes: { $sum: '$breakdown.tax' },
    serviceFees: { $sum: '$breakdown.serviceFee' },
    discounts: { $sum: '$breakdown.discount' },
    damageCharges: { $sum: '$breakdown.damageCharges' },
    lateFees: { $sum: '$breakdown.lateFees' }
};

async function aggregatePaymentSummary(match) {
    const [row] = await Payment.aggregate([
        { $match: match },
        { $group: paymentSummaryGroup },
        { $project: { _id: 0 } }
    ]);
    return (
        row || {
            paymentsCount: 0,
            grossCollected: 0,
            rentalRevenue: 0,
            securityDeposits: 0,
            taxes: 0,
            serviceFees: 0,
            discounts: 0,
            damageCharges: 0,
            lateFees: 0
        }
    );
}

async function aggregatePaymentSeries(match, groupUnit) {
    return Payment.aggregate([
        { $match: match },
        {
            $group: {
                _id: {
                    $dateTrunc: {
                        date: '$createdAt',
                        unit: groupUnit
                    }
                },
                rentalRevenue: { $sum: '$breakdown.rentalAmount' },
                grossCollected: { $sum: '$amount' },
                paymentsCount: { $sum: 1 }
            }
        },
        { $sort: { _id: 1 } },
        {
            $project: {
                _id: 0,
                date: '$_id',
                rentalRevenue: 1,
                grossCollected: 1,
                paymentsCount: 1
            }
        }
    ]);
}

/**
 * Admin single-provider detail: summary + series + booking counts (same shape as prior API).
 */
async function getServiceProviderSalesDetail(serviceProviderId, startDate, endDate, groupUnit) {
    const id =
        serviceProviderId instanceof mongoose.Types.ObjectId
            ? serviceProviderId
            : new mongoose.Types.ObjectId(serviceProviderId);

    const provider = await ServiceProvider.findById(id)
        .select('companyName email verification agreement pricing.commissionRate')
        .lean();

    if (!provider) {
        return { notFound: true };
    }

    const matchBase = {
        owner: id,
        status: 'completed',
        createdAt: { $gte: startDate, $lte: endDate }
    };

    const paymentSummary = await aggregatePaymentSummary(matchBase);

    const bookingsCount = await Booking.countDocuments({
        owner: id,
        createdAt: { $gte: startDate, $lte: endDate }
    });

    const completedBookingsCount = await Booking.countDocuments({
        owner: id,
        status: 'completed',
        createdAt: { $gte: startDate, $lte: endDate }
    });

    const series = await aggregatePaymentSeries(matchBase, groupUnit);

    return {
        provider,
        summary: {
            ...paymentSummary,
            bookingsCount,
            completedBookingsCount
        },
        series
    };
}

/**
 * Platform-wide sales (all completed payments).
 */
async function getPlatformSalesOverview(startDate, endDate, groupUnit) {
    const matchBase = {
        status: 'completed',
        createdAt: { $gte: startDate, $lte: endDate }
    };

    const summary = await aggregatePaymentSummary(matchBase);
    const series = await aggregatePaymentSeries(matchBase, groupUnit);

    return { summary, series };
}

/**
 * Customer spending from completed payments.
 */
async function getCustomerSpendingDetail(customerId, startDate, endDate, groupUnit) {
    const id =
        customerId instanceof mongoose.Types.ObjectId
            ? customerId
            : new mongoose.Types.ObjectId(customerId);

    const matchBase = {
        customer: id,
        status: 'completed',
        createdAt: { $gte: startDate, $lte: endDate }
    };

    const summary = await aggregatePaymentSummary(matchBase);
    const series = await aggregatePaymentSeries(matchBase, groupUnit);

    return { summary, series };
}

module.exports = {
    aggregatePaymentSummary,
    aggregatePaymentSeries,
    getServiceProviderSalesDetail,
    getPlatformSalesOverview,
    getCustomerSpendingDetail
};
