const express = require('express');
const router = express.Router();
const {
    getAllServiceProviders,
    getServiceProviderById,
    verifyServiceProvider,
    rejectServiceProvider,
    suspendServiceProvider,
    reactivateServiceProvider,
    deleteAdminServiceProvider,
    getVerificationStatistics,
    setServiceProviderAgreement,
    getAllCustomers,
    getCustomerById,
    suspendCustomer,
    reactivateCustomer,
    getDamageReports,
    getDamageReportById,
    reviewDamageReport,
    handleDisputeDecision
} = require('../../controllers/admin/admin.controller');
const { protect, authorize } = require('../../middlewares/auth');
const {
    getServiceProvidersSales,
    getServiceProviderSales,
    getPlatformSalesOverview
} = require('../../controllers/admin/analytics.controller');
const {
    getAdminVehicles,
    approveAdminVehicle,
    rejectAdminVehicle,
    deleteAdminVehicle,
    getAdminPendingRequests
} = require('../../controllers/admin/adminVehicles.controller');
const {
    getAdminDrivers,
    approveAdminDriver,
    rejectAdminDriver
} = require('../../controllers/admin/adminDrivers.controller');
const { getAdminDashboardOverview } = require('../../controllers/admin/adminDashboard.controller');
const {
    getAdminChatTranscript
} = require('../../controllers/admin/adminChat.controller');

// Apply admin protection to all routes
router.use(protect);
router.use(authorize('admin'));

// Dashboard & moderation queues
router.get('/dashboard/overview', getAdminDashboardOverview);
router.get('/pending-requests', getAdminPendingRequests);
router.get('/vehicles', getAdminVehicles);
router.patch('/vehicles/:id/approve', approveAdminVehicle);
router.patch('/vehicles/:id/reject', rejectAdminVehicle);
router.delete('/vehicles/:id', deleteAdminVehicle);
router.get('/drivers', getAdminDrivers);
router.patch('/drivers/:id/approve', approveAdminDriver);
router.patch('/drivers/:id/reject', rejectAdminDriver);

// Statistics
router.get('/service-providers/statistics/verification', getVerificationStatistics);

// Analytics
router.get('/analytics/sales/overview', getPlatformSalesOverview);
router.get('/analytics/service-providers/sales', getServiceProvidersSales);
router.get('/analytics/service-providers/:id/sales', getServiceProviderSales);

// Service Provider Management
router.get('/service-providers', getAllServiceProviders);
router.get('/service-providers/:id', getServiceProviderById);

// Verification Actions
router.put('/service-providers/:id/verify', verifyServiceProvider);
router.put('/service-providers/:id/reject', rejectServiceProvider);

// Account Management
router.put('/service-providers/:id/suspend', suspendServiceProvider);
router.put('/service-providers/:id/reactivate', reactivateServiceProvider);
router.delete('/service-providers/:id', deleteAdminServiceProvider);

// Agreement
router.put('/service-providers/:id/agreement', setServiceProviderAgreement);

// Read-only chat support (conversation transcript)
router.get('/chat/transcripts/:conversationId', getAdminChatTranscript);

/**
 * Get all customers
 * @route GET /api/admin/customers
 */
router.get('/customers', getAllCustomers);

/**
 * Get customer by ID
 * @route GET /api/admin/customers/:userId
 */
router.get('/customers/:userId', getCustomerById);

/**
 * Suspend customer account
 * @route PATCH /api/admin/customers/:userId/suspend
 */
router.patch('/customers/:userId/suspend', suspendCustomer);

/**
 * Reactivate customer account
 * @route PATCH /api/admin/customers/:userId/reactivate
 */
router.patch('/customers/:userId/reactivate', reactivateCustomer);

// ==================== DAMAGE REPORT REVIEW (FR9) ====================

/**
 * Get all damage reports
 * @route GET /api/admin/damage-reports
 */
router.get('/damage-reports', getDamageReports);

/**
 * Get damage report by ID
 * @route GET /api/admin/damage-reports/:reportId
 */
router.get('/damage-reports/:reportId', getDamageReportById);

/**
 * Review damage report
 * @route PATCH /api/admin/damage-reports/:reportId/review
 */
router.patch('/damage-reports/:reportId/review', reviewDamageReport);

/**
 * Handle dispute decision
 * @route PATCH /api/admin/damage-reports/:reportId/dispute-decision
 */
router.patch('/damage-reports/:reportId/dispute-decision', handleDisputeDecision);

module.exports = router;
