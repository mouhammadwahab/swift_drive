const express = require('express');
const morgan = require('morgan');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const hpp = require('hpp');
const rateLimit = require('express-rate-limit');

const app = express();

// express-rate-limit requires this when clients send X-Forwarded-For (reverse proxy,
// Cloudflare, ngrok, some IDE port forwarders). Set TRUST_PROXY=0 to disable.
if (process.env.TRUST_PROXY !== 'false' && process.env.TRUST_PROXY !== '0') {
    const n = Number(process.env.TRUST_PROXY);
    app.set('trust proxy', Number.isFinite(n) && n >= 0 ? n : 1);
}

// Security HTTP headers
app.use(helmet());

// Development logging
if (process.env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
} else {
    app.use(morgan('combined'));
}

// CORS - Enable Cross-Origin Resource Sharing
app.use(cors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true
}));

// Compression middleware
app.use(compression());

// Body parser middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Manual NoSQL injection protection middleware (Express v5 compatible)
app.use((req, res, next) => {
    const sanitize = (obj) => {
        if (obj && typeof obj === 'object') {
            Object.keys(obj).forEach(key => {
                if (key.startsWith('$') || key.includes('.')) {
                    delete obj[key];
                } else if (typeof obj[key] === 'object') {
                    sanitize(obj[key]);
                }
            });
        }
        return obj;
    };
    
    if (req.body) sanitize(req.body);
    if (req.query) sanitize(req.query);
    if (req.params) sanitize(req.params);
    
    next();
});

// Manual XSS protection middleware (Express v5 compatible)
app.use((req, res, next) => {
    const clean = (obj) => {
        if (obj && typeof obj === 'object') {
            Object.keys(obj).forEach(key => {
                if (typeof obj[key] === 'string') {
                    // Remove script tags and event handlers
                    obj[key] = obj[key]
                        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
                        .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '')
                        .replace(/on\w+\s*=\s*[^\s>]*/gi, '');
                } else if (typeof obj[key] === 'object') {
                    clean(obj[key]);
                }
            });
        }
        return obj;
    };
    
    if (req.body) clean(req.body);
    if (req.query) clean(req.query);
    if (req.params) clean(req.params);
    
    next();
});

// Prevent parameter pollution
app.use(hpp({
    whitelist: ['status', 'category', 'make', 'model', 'year', 'sortBy', 'sortOrder']
}));

// Rate limiting (lenient in dev: app + portal + Flutter poll many endpoints from one IP)
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: process.env.NODE_ENV === 'production' ? 100 : 3000,
    message: 'Too many requests from this IP, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
});

// Apply rate limiting to all API routes
app.use('/api/', limiter);

// Test route
app.get('/', (req, res) => {
    res.json({
        success: true,
        message: 'SwiftDrive API - Server is running',
        version: '1.0.0',
        timestamp: new Date().toISOString()
    });
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        status: 'healthy',
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

// Routes
const serviceProviderAuthRoutes = require('./src/routes/serviceProviderAuth.routes');
const vehicleRoutes = require('./src/routes/vehicle.routes');
const driverRoutes = require('./src/routes/driver.routes');
const bookingRoutes = require('./src/routes/booking.routes');
const providerBookingRoutes = require('./src/routes/providerBooking.routes');
const { protectServiceProvider, protect, authorize } = require('./src/middlewares/auth');
const {
    getBookingStatistics,
    getProviderBookingById
} = require('./src/controllers/providerBooking.controller');
const adminAuthRoutes = require('./src/routes/admin/adminAuth.routes');
const adminRoutes = require('./src/routes/admin/admin.routes');
const {
    getAdminBookings,
    deleteAdminBooking
} = require('./src/controllers/admin/adminBookings.controller');
const userAuthRoutes = require('./src/routes/userAuth.routes');
const userBookingRoutes = require('./src/routes/userBooking.routes');
const chatRoutes = require('./src/routes/chat.routes');
const damageDetectionRoutes = require('./src/routes/damageDetection.routes');
const favoritesRoutes = require('./src/routes/favorites.routes');
const marketplaceRoutes = require('./src/routes/marketplace.routes');
const paymentRoutes = require('./src/routes/payment.routes');

// Mount routes — nested /service-providers paths MUST register before router.use('/api/service-providers', …)
// or GET /service-providers/bookings/:id falls through incorrectly and yields app-level 404.
app.use('/api/service-providers/vehicles', vehicleRoutes);
app.use('/api/service-providers/drivers', driverRoutes);
// Express 5 + mounted router can miss router.get('/:id'); bind exact paths here (statistics BEFORE :id).
app.get('/api/service-providers/bookings/statistics', protectServiceProvider, getBookingStatistics);
app.get('/api/service-providers/bookings/:id', protectServiceProvider, getProviderBookingById);
app.use('/api/service-providers/bookings', providerBookingRoutes);
app.use('/api/service-providers', serviceProviderAuthRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/admin/auth', adminAuthRoutes);
// Express 5 + mounted /api/admin router: bind booking list/delete here so DELETE always matches
// (same pattern as /api/service-providers/bookings/:id above).
app.get('/api/admin/bookings', protect, authorize('admin'), getAdminBookings);
app.delete('/api/admin/bookings/:id', protect, authorize('admin'), deleteAdminBooking);
app.use('/api/admin', adminRoutes);
app.use('/api/users', userAuthRoutes);
app.use('/api/users/bookings', userBookingRoutes);
app.use('/api/users/favorites', favoritesRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/damage', damageDetectionRoutes);
app.use('/api/marketplace', marketplaceRoutes);
app.use('/api/payments', paymentRoutes);

// 404 handler - Must be after all routes
app.use((req, res, next) => {
    res.status(404).json({
        success: false,
        message: `Route ${req.originalUrl} not found`
    });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Error:', err);

    // Mongoose validation error
    if (err.name === 'ValidationError') {
        const errors = Object.values(err.errors).map(e => e.message);
        return res.status(400).json({
            success: false,
            message: 'Validation Error',
            errors
        });
    }

    // Mongoose duplicate key error
    if (err.code === 11000) {
        const field = Object.keys(err.keyPattern)[0];
        return res.status(400).json({
            success: false,
            message: `${field} already exists`
        });
    }

    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        return res.status(401).json({
            success: false,
            message: 'Invalid token'
        });
    }

    if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
            success: false,
            message: 'Token expired'
        });
    }

    // Default error
    res.status(err.statusCode || 500).json({
        success: false,
        message: err.message || 'Internal Server Error',
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
});

module.exports = app;