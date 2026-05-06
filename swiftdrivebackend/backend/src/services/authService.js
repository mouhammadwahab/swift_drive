/**
 * AUTHENTICATION SERVICE
 * 
 * Centralized service for handling:
 * - JWT token generation and validation
 * - Password management
 * - Role-based token claims
 * - Token blacklisting
 * 
 * Benefits:
 * - Single source of truth for auth logic
 * - Consistent token handling across all user types
 * - Easy to test and maintain
 */

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { getRedisClient, invalidateCache } = require('../config/redis');

// ==================== TOKEN MANAGEMENT ====================

/**
 * Generate JWT token based on user role
 * @param {Object} payload - Token payload {id, role, ...}
 * @param {number} expiresIn - Expiration time (default: '7d')
 * @returns {string} JWT token
 */
const generateToken = (payload, expiresIn = process.env.JWT_EXPIRE || '7d') => {
    try {
        return jwt.sign(payload, process.env.JWT_SECRET, {
            expiresIn,
            issuer: 'swiftdrive-api',
            audience: payload.role
        });
    } catch (error) {
        throw new Error(`Token generation failed: ${error.message}`);
    }
};

/**
 * Verify and decode JWT token
 * @param {string} token - JWT token
 * @returns {Object} Decoded token payload
 */
const verifyToken = (token) => {
    try {
        return jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
        throw new Error(`Token verification failed: ${error.message}`);
    }
};

/**
 * Generate tokens for different user types
 * Each role gets appropriate token configuration
 */
const generateTokensByRole = {
    customer: (userId, firebaseUid) => {
        return generateToken(
            {
                id: userId,
                role: 'customer',
                type: 'access',
                firebaseUid
            },
            '7d'
        );
    },

    service_provider: (providerId) => {
        return generateToken(
            {
                id: providerId,
                role: 'service_provider',
                type: 'access'
            },
            '30d'
        );
    },

    admin: (adminId, adminLevel) => {
        return generateToken(
            {
                id: adminId,
                role: 'admin',
                adminLevel,
                type: 'access'
            },
            '30d'
        );
    }
};

/**
 * Generate refresh token for extended session
 * @param {string} userId - User ID
 * @param {string} role - User role
 * @returns {string} Refresh token
 */
const generateRefreshToken = (userId, role) => {
    return generateToken(
        {
            id: userId,
            role,
            type: 'refresh'
        },
        '90d'
    );
};

/**
 * Blacklist a token (add to Redis)
 * @param {string} token - JWT token
 * @param {number} ttl - Time to live in seconds
 */
const blacklistToken = async (token) => {
    const redisClient = getRedisClient();
    if (!redisClient) return;

    try {
        const decoded = jwt.decode(token);
        const ttl = Math.ceil((decoded.exp * 1000 - Date.now()) / 1000);
        
        if (ttl > 0) {
            redisClient.setex(`blacklist:${token}`, ttl, '1', (err) => {
                if (err) console.warn('Blacklist token error:', err);
            });
        }
    } catch (error) {
        console.warn('Blacklist error:', error);
    }
};

/**
 * Check if token is blacklisted
 * @param {string} token - JWT token
 * @returns {Promise<boolean>} True if blacklisted
 */
const isTokenBlacklisted = async (token) => {
    return new Promise((resolve) => {
        const redisClient = getRedisClient();
        if (!redisClient) return resolve(false);

        redisClient.exists(`blacklist:${token}`, (err, exists) => {
            if (err) {
                console.warn('Blacklist check error:', err);
                return resolve(false);
            }
            resolve(exists === 1);
        });
    });
};

// ==================== PASSWORD MANAGEMENT ====================

/**
 * Hash password with bcrypt
 * @param {string} password - Plain text password
 * @returns {Promise<string>} Hashed password
 */
const hashPassword = async (password) => {
    try {
        const salt = await bcrypt.genSalt(10);
        return await bcrypt.hash(password, salt);
    } catch (error) {
        throw new Error(`Password hashing failed: ${error.message}`);
    }
};

/**
 * Compare password with hash
 * @param {string} plainPassword - Plain text password
 * @param {string} hashedPassword - Hashed password
 * @returns {Promise<boolean>} True if matches
 */
const comparePassword = async (plainPassword, hashedPassword) => {
    try {
        return await bcrypt.compare(plainPassword, hashedPassword);
    } catch (error) {
        throw new Error(`Password comparison failed: ${error.message}`);
    }
};

// ==================== CACHE MANAGEMENT ====================

/**
 * Cache user session
 * @param {string} userId - User ID
 * @param {string} role - User role
 * @param {Object} data - User data to cache
 * @param {number} ttl - Time to live in seconds
 */
const cacheUserSession = (userId, role, data, ttl = 3600) => {
    const redisClient = getRedisClient();
    if (!redisClient) return;

    let payload;
    try {
        payload = JSON.stringify(data);
    } catch (e) {
        console.warn('Session cache skipped (JSON error):', e.message);
        return;
    }

    const key = `session:${role}:${userId}`;
    redisClient.setex(key, ttl, payload, (err) => {
        if (err) console.warn('Session cache error:', err);
    });
};

/**
 * Get cached user session
 * @param {string} userId - User ID
 * @param {string} role - User role
 * @returns {Promise<Object|null>} Cached session data or null
 */
const getCachedUserSession = (userId, role) => {
    return new Promise((resolve) => {
        const redisClient = getRedisClient();
        if (!redisClient) return resolve(null);

        const key = `session:${role}:${userId}`;
        redisClient.get(key, (err, data) => {
            if (err) {
                console.warn('Session cache get error:', err);
                return resolve(null);
            }
            try {
                return resolve(data ? JSON.parse(data) : null);
            } catch (parseErr) {
                console.warn('Session cache parse error:', parseErr);
                return resolve(null);
            }
        });
    });
};

/**
 * Invalidate user session cache
 * @param {string} userId - User ID
 * @param {string} role - User role
 */
const invalidateUserSession = (userId, role) => {
    const redisClient = getRedisClient();
    if (!redisClient) return;

    redisClient.del(`session:${role}:${userId}`, (err) => {
        if (err) console.warn('Session invalidate error:', err);
    });
};

// ==================== PASSWORD RESET MANAGEMENT ====================

/**
 * Generate password reset token
 * Stores token in Redis with 1-hour TTL
 * @param {string} userId - User ID
 * @returns {Object} Reset token info
 */
const generatePasswordResetToken = (userId) => {
    try {
        // Create a random token
        const resetToken = crypto.randomBytes(32).toString('hex');
        // Hash the token for storage
        const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
        
        // Store in Redis with 1 hour expiry
        const redisClient = getRedisClient();
        if (redisClient) {
            redisClient.setex(
                `reset-token:${userId}:${hashedToken}`,
                3600, // 1 hour
                JSON.stringify({
                    userId,
                    createdAt: new Date(),
                    used: false
                }),
                (err) => {
                    if (err) console.warn('Reset token storage error:', err);
                }
            );
        }

        return {
            resetToken, // Send this to user (in email link)
            hashedToken, // Store in DB if needed
            expiresIn: 3600
        };
    } catch (error) {
        throw new Error(`Password reset token generation failed: ${error.message}`);
    }
};

/**
 * Verify password reset token
 * @param {string} userId - User ID
 * @param {string} resetToken - Reset token from user
 * @returns {Promise<boolean>} True if token is valid
 */
const verifyPasswordResetToken = async (userId, resetToken) => {
    return new Promise((resolve) => {
        try {
            const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
            const redisClient = getRedisClient();
            
            if (!redisClient) return resolve(false);

            const key = `reset-token:${userId}:${hashedToken}`;
            redisClient.get(key, (err, data) => {
                if (err || !data) {
                    return resolve(false);
                }

                try {
                    const tokenData = JSON.parse(data);
                    resolve(!tokenData.used);
                } catch (parseErr) {
                    resolve(false);
                }
            });
        } catch (error) {
            console.warn('Token verification error:', error);
            resolve(false);
        }
    });
};

/**
 * Invalidate password reset token after use
 * @param {string} userId - User ID
 * @param {string} resetToken - Reset token
 */
const invalidatePasswordResetToken = (userId, resetToken) => {
    const redisClient = getRedisClient();
    if (!redisClient) return;

    try {
        const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
        const key = `reset-token:${userId}:${hashedToken}`;
        redisClient.del(key, (err) => {
            if (err) console.warn('Reset token invalidation error:', err);
        });
    } catch (error) {
        console.warn('Token invalidation error:', error);
    }
};

module.exports = {
    // Token management
    generateToken,
    verifyToken,
    generateTokensByRole,
    generateRefreshToken,
    blacklistToken,
    isTokenBlacklisted,

    // Password management
    hashPassword,
    comparePassword,
    generatePasswordResetToken,
    verifyPasswordResetToken,
    invalidatePasswordResetToken,

    // Cache management
    cacheUserSession,
    getCachedUserSession,
    invalidateUserSession
};
