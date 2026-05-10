/**
 * Driver listing on the marketplace / booking picker is limited to records
 * that are admin-approved. Legacy documents created before `approvalStatus`
 * existed are treated as approved so production data keeps working.
 */
function driverPublicApprovedMatch() {
    return {
        $or: [
            { approvalStatus: 'approved' },
            { approvalStatus: { $exists: false } }
        ]
    };
}

module.exports = {
    driverPublicApprovedMatch
};
