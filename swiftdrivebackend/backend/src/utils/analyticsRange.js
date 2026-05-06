/**
 * @param {import('express').Request} req
 * @returns {{ error?: string, startDate?: Date, endDate?: Date }}
 */
const parseDateRange = (req) => {
    const now = new Date();
    const startDate = req.query.startDate
        ? new Date(req.query.startDate)
        : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const endDate = req.query.endDate ? new Date(req.query.endDate) : now;

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
        return { error: 'Invalid startDate or endDate' };
    }

    if (startDate > endDate) {
        return { error: 'startDate must be <= endDate' };
    }

    return { startDate, endDate };
};

const getGroupUnit = (groupBy) => {
    switch ((groupBy || 'day').toLowerCase()) {
        case 'day':
            return 'day';
        case 'week':
            return 'week';
        case 'month':
            return 'month';
        default:
            return null;
    }
};

module.exports = { parseDateRange, getGroupUnit };
