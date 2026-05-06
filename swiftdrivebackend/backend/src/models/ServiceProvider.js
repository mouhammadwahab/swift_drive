const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const serviceProviderSchema = new mongoose.Schema({
    // Basic Information
    companyName: {
        type: String,
        required: [true, 'Company name is required'],
        trim: true,
        maxlength: [100, 'Company name cannot exceed 100 characters']
    },
    businessType: {
        type: String,
        enum: ['rental_agency', 'independent_owner', 'fleet_operator', 'car_dealership'],
        required: [true, 'Business type is required']
    },
    ownerName: {
        firstName: { type: String, required: true, trim: true },
        lastName: { type: String, required: true, trim: true }
    },
    email: {
        type: String,
        required: [true, 'Email is required'],
        unique: true,
        lowercase: true,
        trim: true,
        match: [/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
    },
    password: {
        type: String,
        required: [true, 'Password is required'],
        minlength: [8, 'Password must be at least 8 characters'],
        select: false
    },
    phone: {
        primary: { 
            type: String, 
            required: [true, 'Primary phone is required'],
            match: [/^[0-9]{10,15}$/, 'Please enter a valid phone number']
        },
        secondary: { 
            type: String,
            match: [/^[0-9]{10,15}$/, 'Please enter a valid phone number']
        }
    },
    // Business Address
    businessAddress: {
        street: { type: String, required: true, trim: true },
        city: { type: String, required: true, trim: true, index: true },
        state: { type: String, trim: true },
        country: { type: String, required: true, trim: true },
        zipCode: { type: String, trim: true },
        coordinates: {
            latitude: { type: Number },
            longitude: { type: Number }
        }
    },
    // Service Areas (cities/regions they operate in)
    serviceAreas: [{
        city: { type: String, required: true, index: true },
        state: { type: String },
        radius: { type: Number } // in kilometers
    }],
    // Business Registration
    registration: {
        businessLicenseNumber: { type: String, required: true, unique: true },
        taxId: { type: String, required: true },
        registrationDate: { type: Date },
        expiryDate: { type: Date },
        registrationDocuments: [{
            type: { type: String, enum: ['license', 'tax_document', 'insurance', 'incorporation'] },
            url: { type: String },
            uploadedAt: { type: Date, default: Date.now },
            verified: { type: Boolean, default: false }
        }]
    },
    // Verification Status
    verification: {
        status: { 
            type: String, 
            enum: ['pending', 'under_review', 'verified', 'rejected', 'suspended'],
            default: 'pending',
            index: true
        },
        submittedAt: { type: Date },
        underReviewAt: { type: Date },
        verifiedAt: { type: Date },
        verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
        rejectionReason: { type: String },
        documents: {
            identity: { verified: { type: Boolean, default: false }, url: String },
            business: { verified: { type: Boolean, default: false }, url: String },
            insurance: { verified: { type: Boolean, default: false }, url: String }
        }
    },

    // Agreement / Terms acceptance
    agreement: {
        status: {
            type: String,
            enum: ['pending', 'signed'],
            default: 'pending',
            index: true
        },
        version: { type: String },
        documentUrl: { type: String },
        signedAt: { type: Date },
        signerIp: { type: String }
    },
    // Profile Information
    profile: {
        logo: { type: String },
        coverImage: { type: String },
        description: { type: String, maxlength: 1000 },
        establishedYear: { type: Number, min: 1900 },
        website: { type: String },
        socialMedia: {
            facebook: { type: String },
            instagram: { type: String },
            twitter: { type: String }
        }
    },
    // Fleet Information
    fleet: {
        totalVehicles: { type: Number, default: 0 },
        activeVehicles: { type: Number, default: 0 },
        vehicleCategories: [{
            category: { type: String },
            count: { type: Number }
        }],
        vehicles: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle' }]
    },
    // Business Hours
    businessHours: [{
        day: { 
            type: String, 
            enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
        },
        isOpen: { type: Boolean, default: true },
        openTime: { type: String }, // "09:00"
        closeTime: { type: String }, // "18:00"
        is24Hours: { type: Boolean, default: false }
    }],
    // Services Offered
    services: [{
        type: String,
        enum: ['self_drive', 'chauffeur_driven', 'airport_pickup', 'delivery', 'long_term_rental', 'corporate_rental']
    }],
    // Pricing & Commission
    pricing: {
        commissionRate: { type: Number, default: 15, min: 0, max: 100 }, // Platform commission percentage
        minimumBookingDuration: { type: Number, default: 1 }, // in days
        cancellationPolicy: {
            type: String,
            enum: ['flexible', 'moderate', 'strict'],
            default: 'moderate'
        }
    },
    // Financial Information
    financial: {
        bankDetails: {
            accountHolderName: { type: String },
            accountNumber: { type: String },
            bankName: { type: String },
            ifscCode: { type: String },
            swiftCode: { type: String },
            verified: { type: Boolean, default: false }
        },
        totalEarnings: { type: Number, default: 0 },
        pendingPayouts: { type: Number, default: 0 },
        completedPayouts: { type: Number, default: 0 }
    },
    // Statistics
    statistics: {
        totalBookings: { type: Number, default: 0 },
        completedBookings: { type: Number, default: 0 },
        cancelledBookings: { type: Number, default: 0 },
        totalRevenue: { type: Number, default: 0 },
        averageBookingValue: { type: Number, default: 0 }
    },
    // Rating and Reviews
    rating: {
        overall: { type: Number, default: 0, min: 0, max: 5 },
        serviceQuality: { type: Number, default: 0, min: 0, max: 5 },
        vehicleCondition: { type: Number, default: 0, min: 0, max: 5 },
        communication: { type: Number, default: 0, min: 0, max: 5 },
        valueForMoney: { type: Number, default: 0, min: 0, max: 5 },
        totalReviews: { type: Number, default: 0 }
    },
    // Subscription/Plan
    subscription: {
        plan: { 
            type: String, 
            enum: ['free', 'basic', 'premium', 'enterprise'],
            default: 'free'
        },
        startDate: { type: Date },
        endDate: { type: Date },
        isActive: { type: Boolean, default: true },
        features: [{ type: String }]
    },
    // Performance Metrics
    performance: {
        responseTime: { type: Number, default: 0 }, // Average response time in hours
        acceptanceRate: { type: Number, default: 0 }, // Percentage of bookings accepted
        cancellationRate: { type: Number, default: 0 }, // Percentage of bookings cancelled by provider
        damageIncidents: { type: Number, default: 0 }
    },
    // Account Status
    status: {
        isActive: { type: Boolean, default: true, index: true },
        isSuspended: { type: Boolean, default: false },
        suspensionReason: { type: String },
        suspendedAt: { type: Date },
        suspendedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' }
    },
    // Notifications Preferences
    notifications: {
        email: { type: Boolean, default: true },
        sms: { type: Boolean, default: true },
        push: { type: Boolean, default: true },
        newBookings: { type: Boolean, default: true },
        damageAlerts: { type: Boolean, default: true },
        paymentUpdates: { type: Boolean, default: true },
        reviewAlerts: { type: Boolean, default: true }
    },
    // Firebase Device Token (for push notifications)
    deviceToken: {
        type: String,
        sparse: true
    },
    // Connected Customers (for quick stats)
    connectedCustomers: [{
        customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        totalBookings: { type: Number, default: 0 },
        lastBookingDate: { type: Date }
    }],
    // Marketplace Features
    marketplace: {
        isFeatured: { type: Boolean, default: false },
        featuredUntil: { type: Date },
        badges: [{ 
            type: String, 
            enum: ['verified', 'top_rated', 'quick_responder', 'trusted', 'new'] 
        }],
        joinedDate: { type: Date, default: Date.now }
    },
    // Login tracking
    lastLogin: { type: Date },
    loginHistory: [{
        timestamp: { type: Date, default: Date.now },
        ipAddress: { type: String },
        device: { type: String }
    }],
    resetPasswordToken: String,
    resetPasswordExpire: Date,
    verificationToken: String,
    verificationTokenExpire: Date
}, {
    timestamps: true
});

// Indexes for optimized queries
serviceProviderSchema.index({ email: 1 });
serviceProviderSchema.index({ 'verification.status': 1, 'status.isActive': 1 });
serviceProviderSchema.index({ 'rating.overall': -1, 'status.isActive': 1 });
serviceProviderSchema.index({ 'marketplace.isFeatured': 1, 'status.isActive': 1 });
serviceProviderSchema.index({ businessType: 1 });
serviceProviderSchema.index({ 'businessAddress.city': 1, 'status.isActive': 1 });
serviceProviderSchema.index({ createdAt: -1 });

// Compound indexes for common queries
serviceProviderSchema.index({ 'status.isActive': 1, 'verification.status': 1 });
serviceProviderSchema.index({ 'marketplace.badges': 1, 'status.isActive': 1 });

// Text search index
serviceProviderSchema.index({
    companyName: 'text',
    'profile.description': 'text',
    'businessAddress.city': 'text'
});

// ==================== MIDDLEWARE ====================

/**
 * Pre-save middleware - handles password hashing and data cleanup
 * Best Practice: Single pre-save hook to avoid conflicts
 */
serviceProviderSchema.pre('save', async function() {
    // 1. Hash password if modified
    if (this.isModified('password')) {
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
    }
    
    // 2. Limit login history to last 20 entries (performance optimization)
    if (this.loginHistory && this.loginHistory.length > 20) {
        this.loginHistory = this.loginHistory.slice(-20);
    }
});

// ==================== INSTANCE METHODS ====================

/**
 * Compare entered password with hashed password
 * @param {string} enteredPassword - Plain text password to compare
 * @returns {Promise<boolean>} - Returns true if passwords match
 */
serviceProviderSchema.methods.comparePassword = async function(enteredPassword) {
    try {
        return await bcrypt.compare(enteredPassword, this.password);
    } catch (error) {
        throw new Error('Password comparison failed');
    }
};

/**
 * Update statistics from bookings
 * Called periodically or after booking completion
 */
serviceProviderSchema.methods.updateStatistics = async function() {
    const Booking = mongoose.model('Booking');
    const bookings = await Booking.find({ owner: this._id });
    
    this.statistics.totalBookings = bookings.length;
    this.statistics.completedBookings = bookings.filter(b => b.status === 'completed').length;
    this.statistics.cancelledBookings = bookings.filter(b => b.status === 'cancelled').length;
    
    const completedBookings = bookings.filter(b => b.status === 'completed');
    this.statistics.totalRevenue = completedBookings.reduce((sum, b) => sum + (b.pricing?.total || 0), 0);
    this.statistics.averageBookingValue = completedBookings.length > 0 
        ? this.statistics.totalRevenue / completedBookings.length 
        : 0;
    
    await this.save();
};

/**
 * Get public profile (without sensitive data)
 * Used for marketplace listing
 * @returns {Object} Sanitized provider data
 */
serviceProviderSchema.methods.getPublicProfile = function() {
    const providerObj = this.toObject();
    // Remove sensitive fields
    delete providerObj.password;
    delete providerObj.resetPasswordToken;
    delete providerObj.resetPasswordExpire;
    delete providerObj.verificationToken;
    delete providerObj.verificationTokenExpire;
    delete providerObj.loginHistory;
    delete providerObj.__v;
    
    // Only show documents if verified
    if (this.verification?.status !== 'verified') {
        providerObj.verification = {
            status: this.verification?.status,
            verifiedAt: this.verification?.verifiedAt
        };
    }
    
    return providerObj;
};

/**
 * Add login entry
 * @param {string} ipAddress - Client IP address
 * @param {string} device - Device info
 */
serviceProviderSchema.methods.addLoginEntry = function(ipAddress, device) {
    this.lastLogin = new Date();
    this.loginHistory.push({
        timestamp: new Date(),
        ipAddress,
        device
    });
    
    // Keep only last 50 entries
    if (this.loginHistory.length > 50) {
        this.loginHistory = this.loginHistory.slice(-50);
    }
};

/**
 * Check if provider is verified and active
 * @returns {boolean} True if verified and active
 */
serviceProviderSchema.methods.isVerifiedAndActive = function() {
    return this.verification?.status === 'verified' && 
           this.status?.isActive === true && 
           this.status?.isSuspended === false;
};

// ==================== VIRTUALS ====================

/**
 * Virtual for full owner name
 */
serviceProviderSchema.virtual('ownerFullName').get(function() {
    return `${this.ownerName.firstName} ${this.ownerName.lastName}`;
});

/**
 * Virtual to check if subscription is active
 */
serviceProviderSchema.virtual('hasActiveSubscription').get(function() {
    return this.subscription?.isActive === true && 
           this.subscription?.endDate && 
           new Date() < this.subscription.endDate;
});

/**
 * Virtual for business rating summary
 */
serviceProviderSchema.virtual('ratingsSummary').get(function() {
    return {
        overall: this.rating.overall,
        serviceQuality: this.rating.serviceQuality,
        vehicleCondition: this.rating.vehicleCondition,
        communication: this.rating.communication,
        valueForMoney: this.rating.valueForMoney,
        totalReviews: this.rating.totalReviews
    };
});

serviceProviderSchema.set('toJSON', { virtuals: true });
serviceProviderSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('ServiceProvider', serviceProviderSchema);
