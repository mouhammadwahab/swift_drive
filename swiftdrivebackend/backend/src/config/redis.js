/**
 * REDIS CONFIGURATION & CONNECTION
 * 
 * Used for:
 * - Session management
 * - Token blacklisting
 * - User profile caching
 * - Service provider listing cache
 * - Rate limiting
 * - Real-time notifications queue
 */

const redis = require('redis');

let redisClient;

const connectRedis = async () => {
    try {
        redisClient = redis.createClient({
            host: process.env.REDIS_HOST || 'localhost',
            port: process.env.REDIS_PORT || 6379,
            password: process.env.REDIS_PASSWORD || undefined,
            retry_strategy: (options) => {
                if (options.error && options.error.code === 'ECONNREFUSED') {
                    console.warn('Redis connection refused, continuing without cache');
                    return new Error('Redis connection refused');
                }
                if (options.total_retry_time > 1000 * 60 * 60) {
                    return new Error('End of retry attempts');
                }
                return Math.min(options.attempt * 100, 3000);
            }
        });

        redisClient.on('error', (err) => {
            if (process.env.NODE_ENV === 'production') {
                console.error('Redis error:', err);
            } else {
                console.warn('Redis warning (optional):', err.message);
            }
        });

        redisClient.on('connect', () => {
            console.log('Redis connected successfully');
        });

        return redisClient;
    } catch (error) {
        console.warn('Redis connection error:', error.message);
        return null;
    }
};

/**
 * Get Redis client instance
 * @returns {Object} Redis client or null if not connected
 */
const getRedisClient = () => redisClient;

/**
 * Cache helper function
 * @param {string} key - Cache key
 * @param {Function} callback - Function to execute if cache miss
 * @param {number} ttl - Time to live in seconds (default: 3600)
 * @returns {Promise} Cached or newly computed value
 */
const getOrSetCache = async (key, callback, ttl = 3600) => {
    if (!redisClient) {
        return await callback();
    }

    return new Promise((resolve, reject) => {
        redisClient.get(key, async (err, data) => {
            if (err) {
                console.warn('Cache get error:', err);
                return resolve(await callback());
            }

            if (data) {
                try {
                    return resolve(JSON.parse(data));
                } catch (parseErr) {
                    console.warn('Cache parse error:', parseErr);
                    return resolve(await callback());
                }
            }

            try {
                const result = await callback();
                redisClient.setex(key, ttl, JSON.stringify(result), (setErr) => {
                    if (setErr) console.warn('Cache set error:', setErr);
                });
                resolve(result);
            } catch (err) {
                reject(err);
            }
        });
    });
};

/**
 * Invalidate cache key
 * @param {string} key - Cache key or pattern (supports wildcards)
 */
const invalidateCache = (key) => {
    if (!redisClient) return;

    if (key.includes('*')) {
        redisClient.keys(key, (err, keys) => {
            if (err) {
                console.warn('Cache invalidate error:', err);
                return;
            }
            if (keys && keys.length > 0) {
                redisClient.del(...keys);
            }
        });
    } else {
        redisClient.del(key);
    }
};

module.exports = {
    connectRedis,
    getRedisClient,
    getOrSetCache,
    invalidateCache
};
