/**
 * AUTHENTICATION MIDDLEWARE
 * 
 * Handles JWT token verification for different user roles:
 * - Customer (Firebase OAuth)
 * - Service Provider (Email/Password)
 * - Admin
 * 
 * Features:
 * - Token blacklist checking
 * - Role-based access control
 * - User data fetching
 * - Session validation
 */

const jwt = require('jsonwebtoken');
const { ServiceProvider, Admin, User } = require('../models');
const { isTokenBlacklisted } = require('../services/authService');
const { sendError } = require('../services/responseService');

/**
 * Main authentication middleware
 * Verifies JWT token and attaches user to request
 */
exports.protect = async (req, res, next) => {
    let token;

    // Extract token from Authorization header
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        token = req.headers.authorization.split(' ')[1];
    }

    // Check if token exists
    if (!token) {
        return sendError(res, 401, 'Not authorized to access this route. No token provided.');
    }

    try {
        // Check if token is blacklisted
        const blacklisted = await isTokenBlacklisted(token);
        if (blacklisted) {
            return sendError(res, 401, 'Token has been revoked. Please login again.');
        }

        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Fetch user based on role
        let user;
        switch (decoded.role) {
            case 'service_provider':
                user = await ServiceProvider.findById(decoded.id).select('-password');
                if (!user) {
                    return sendError(res, 401, 'Service provider not found');
                }
                // Check if provider is suspended
                if (user.status?.isSuspended) {
                    return sendError(res, 403, 'Your account has been suspended');
                }
                break;

            case 'admin':
                user = await Admin.findById(decoded.id).select('-password');
                if (!user) {
                    return sendError(res, 401, 'Admin not found');
                }
                // Check if admin is active
                if (!user.isActive) {
                    return sendError(res, 403, 'Your admin account is inactive');
                }
                break;

            case 'customer':
                user = await User.findById(decoded.id).select('-password');
                if (!user) {
                    return sendError(res, 401, 'Customer not found');
                }
                // Check if customer is suspended
                if (user.accountStatus?.isSuspended) {
                    return sendError(res, 403, 'Your account has been suspended');
                }
                break;

            default:
                return sendError(res, 401, 'Invalid user role in token');
        }

        // Attach user and token info to request
        req.user = user;
        req.token = token;
        req.userId = decoded.id;
        req.userRole = decoded.role;
        req.decoded = decoded;

        next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return sendError(res, 401, 'Token has expired. Please login again.');
        }
        if (error.name === 'JsonWebTokenError') {
            return sendError(res, 401, 'Invalid token. Please login again.');
        }
        return sendError(res, 500, 'Authentication error', error);
    }
};

/**
 * Authorize specific roles
 * @param {...string} roles - Allowed roles
 * @returns {Function} Middleware function
 */
exports.authorize = (...roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.userRole)) {
            return sendError(
                res,
                403,
                `User role '${req.userRole}' is not authorized to access this resource. Allowed roles: ${roles.join(', ')}`
            );
        }
        next();
    };
};

/**
 * Verify customer role
 */
exports.verifyCustomer = (req, res, next) => {
    if (req.userRole !== 'customer') {
        return sendError(res, 403, 'Only customers can access this resource');
    }
    next();
};

/**
 * Verify service provider role
 */
exports.verifyServiceProvider = (req, res, next) => {
    if (req.userRole !== 'service_provider') {
        return sendError(res, 403, 'Only service providers can access this resource');
    }
    
    // Also check if provider is verified
    if (req.user.verification?.status !== 'verified') {
        return sendError(res, 403, 'Service provider account is not verified');
    }
    
    next();
};

/**
 * Verify admin role
 */
exports.verifyAdmin = (req, res, next) => {
    if (req.userRole !== 'admin') {
        return sendError(res, 403, 'Only admins can access this resource');
    }
    next();
};

/**
 * Verify super admin
 */
exports.verifySuperAdmin = (req, res, next) => {
    if (req.userRole !== 'admin' || req.user.adminLevel !== 'super_admin') {
        return sendError(res, 403, 'Only super admins can access this resource');
    }
    next();
};

/**
 * Check user ownership
 * Used for profile updates and booking operations
 * @param {Function} callback - Custom logic to check ownership
 * @returns {Function} Middleware function
 */
exports.checkOwnership = (callback) => {
    return async (req, res, next) => {
        try {
            const isOwner = await callback(req);
            if (!isOwner) {
                return sendError(res, 403, 'You do not have permission to perform this action');
            }
            next();
        } catch (error) {
            return sendError(res, 500, 'Authorization check failed', error);
        }
    };
};

/**
 * Service Provider specific protection
 * Verifies JWT token and ensures user is a service provider
 */
exports.protectServiceProvider = async (req, res, next) => {
    let token;

    // Extract token from Authorization header
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        token = req.headers.authorization.split(' ')[1];
    }

    // Check if token exists
    if (!token) {
        return sendError(res, 401, 'Not authorized to access this route. No token provided.');
    }

    try {
        // Check if token is blacklisted
        const blacklisted = await isTokenBlacklisted(token);
        if (blacklisted) {
            return sendError(res, 401, 'Token has been revoked. Please login again.');
        }

        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Ensure user is a service provider
        if (decoded.role !== 'service_provider') {
            return sendError(res, 403, 'Access denied. Service provider only.');
        }

        const rawId = decoded.id ?? decoded.userId ?? decoded.sub;
        const userId =
            rawId && typeof rawId === 'object' && typeof rawId.toString === 'function'
                ? String(rawId)
                : rawId;

        if (!userId) {
            return sendError(res, 401, 'Invalid token: missing user id');
        }

        // Fetch service provider
        const serviceProvider = await ServiceProvider.findById(userId).select('-password');

        if (!serviceProvider) {
            return sendError(res, 401, 'Service provider not found');
        }

        // Check if provider is active
        if (serviceProvider.status?.isActive === false) {
            return sendError(res, 403, 'Your account is not active');
        }

        // Check if provider is suspended
        if (serviceProvider.status?.isSuspended) {
            return sendError(res, 403, 'Your account has been suspended');
        }

        // Attach service provider to request
        req.serviceProvider = serviceProvider;
        req.user = serviceProvider;
        req.userId = userId;
        req.userRole = 'service_provider';
        req.token = token;
        req.decoded = decoded;

        next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return sendError(res, 401, 'Token has expired. Please login again.');
        }
        if (error.name === 'JsonWebTokenError') {
            return sendError(res, 401, 'Invalid token. Please login again.');
        }
        return sendError(res, 500, 'Authentication error', error);
    }
};

/**
 * Check if service provider is verified
 */
exports.checkVerification = (req, res, next) => {
    if (req.serviceProvider?.verification?.status !== 'verified') {
        return sendError(res, 403, 'Service provider account is not verified');
    }
    next();
};
