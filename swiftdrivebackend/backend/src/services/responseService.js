const User = require('../models/User');

/**
 * RESPONSE UTILITIES
 * 
 * Standardized response format for all API endpoints
 * Ensures consistency across different user types and endpoints
 * 
 * Format:
 * {
 *   success: boolean,
 *   statusCode: number,
 *   message: string,
 *   data: any,
 *   error: any (optional),
 *   timestamp: ISO string
 * }
 */

/**
 * Send success response
 * @param {Object} res - Express response object
 * @param {number} statusCode - HTTP status code (default: 200)
 * @param {string} message - Response message
 * @param {Object} data - Response data
 */
const sendSuccess = (res, statusCode = 200, message, data = null) => {
    res.status(statusCode).json({
        success: true,
        statusCode,
        message,
        data,
        timestamp: new Date().toISOString()
    });
};

/**
 * JSON-serializable error detail (Error instances stringify as {} otherwise).
 */
const formatErrorDetail = (error) => {
    if (error == null) return undefined;
    if (error instanceof Error) {
        const out = { name: error.name, message: error.message };
        if (process.env.NODE_ENV !== 'production' && error.stack) {
            out.stack = error.stack;
        }
        return out;
    }
    return error;
};

/**
 * Send error response
 * @param {Object} res - Express response object
 * @param {number} statusCode - HTTP status code (default: 500)
 * @param {string} message - Error message
 * @param {Object} error - Error details (optional)
 */
const sendError = (res, statusCode = 500, message, error = null) => {
    res.status(statusCode).json({
        success: false,
        statusCode,
        message,
        error: formatErrorDetail(error),
        timestamp: new Date().toISOString()
    });
};

/**
 * Send authentication response with token
 * @param {Object} res - Express response object
 * @param {number} statusCode - HTTP status code
 * @param {string} message - Response message
 * @param {Object} user - User object (sensitive data removed)
 * @param {string} token - JWT token
 * @param {string} refreshToken - Refresh token (optional)
 */
const sendAuthResponse = (
    res,
    statusCode = 200,
    message,
    user,
    token,
    refreshToken = null
) => {
    const response = {
        success: true,
        statusCode,
        message,
        data: {
            user,
            accessToken: token
        },
        timestamp: new Date().toISOString()
    };

    if (refreshToken) {
        response.data.refreshToken = refreshToken;
    }

    res.status(statusCode).json(response);
};

/**
 * Sanitize user object - remove sensitive fields
 * @param {Object} user - User document
 * @param {string} role - User role
 * @returns {Object} Sanitized user object
 */
const sanitizeUser = (user, role) => {
    const userObj = user.toObject ? user.toObject() : user;

    // Fields to always remove
    const fieldsToRemove = ['password', '__v', 'resetPasswordToken', 'resetPasswordExpire'];

    // Remove sensitive fields
    fieldsToRemove.forEach(field => delete userObj[field]);

    // Role-specific sanitization
    switch (role) {
        case 'customer':
            // Remove fields not needed in response
            delete userObj.verificationToken;
            delete userObj.verificationTokenExpire;
            userObj.missingProfileFields = User.customerProfileMissingFields(userObj);
            break;
        case 'service_provider':
            // For service providers, we might want to keep more data
            // but remove verification documents URLs if not verified
            if (userObj.verification?.status !== 'verified') {
                if (userObj.verification?.documents) {
                    userObj.verification.documents = {};
                }
            }
            break;
        case 'admin':
            // Admin responses can be more detailed
            break;
    }

    return userObj;
};

/**
 * Format error response for validation errors
 * @param {Object} errors - Validation errors
 * @returns {Object} Formatted errors
 */
const formatValidationErrors = (errors) => {
    if (Array.isArray(errors)) {
        return errors.map(err => ({
            field: err.path,
            message: err.message
        }));
    }

    // For mongoose validation errors
    const formatted = {};
    Object.keys(errors).forEach(key => {
        formatted[key] = errors[key].message;
    });
    return formatted;
};

/**
 * Handle async controller errors
 * @param {Function} fn - Async controller function
 * @returns {Function} Wrapped controller with error handling
 */
const asyncHandler = (fn) => (req, res, next) => {
    return Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * Paginate results
 * @param {number} total - Total items
 * @param {number} page - Current page (1-indexed)
 * @param {number} limit - Items per page
 * @returns {Object} Pagination metadata
 */
const getPaginationMeta = (total, page = 1, limit = 20) => {
    const totalPages = Math.ceil(total / limit);
    return {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
    };
};

/**
 * Format paginated response
 * @param {Object} res - Express response object
 * @param {Array} data - Data array
 * @param {Object} pagination - Pagination metadata
 * @param {string} message - Response message
 * @param {number} statusCode - HTTP status code
 */
const sendPaginatedResponse = (
    res,
    data,
    pagination,
    message = 'Data retrieved successfully',
    statusCode = 200
) => {
    res.status(statusCode).json({
        success: true,
        statusCode,
        message,
        data,
        pagination,
        timestamp: new Date().toISOString()
    });
};

module.exports = {
    sendSuccess,
    sendError,
    sendAuthResponse,
    sanitizeUser,
    formatValidationErrors,
    formatErrorDetail,
    asyncHandler,
    getPaginationMeta,
    sendPaginatedResponse
};
