const mongoose = require('mongoose');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

/** Deterministic synthetic phone (legacy); must not count as "complete". */
function syntheticPhoneFromFirebaseUid(firebaseUid) {
    const buf = crypto.createHash('sha256').update(String(firebaseUid)).digest();
    const n = buf.readUInt32BE(0) % 9000000000 + 1000000000;
    return String(n);
}

function isSyntheticPhoneForUid(phone, firebaseUid) {
    if (!phone || !firebaseUid) return true;
    const digits = String(phone).replace(/\D/g, '');
    return digits === syntheticPhoneFromFirebaseUid(firebaseUid);
}

function isPlaceholderAddress(city, country) {
    const c = String(city ?? '').trim().toLowerCase();
    const co = String(country ?? '').trim().toLowerCase();
    return !c || !co || c === 'unknown' || co === 'unknown';
}

function isReasonableAdultDob(d) {
    if (!d) return false;
    const dt = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(dt.getTime())) return false;
    const now = Date.now();
    const ageMs = now - dt.getTime();
    const years = ageMs / (365.25 * 24 * 60 * 60 * 1000);
    return years >= 18 && years <= 100;
}

/**
 * True when renter profile meets app / rental requirements (Mongo is source of truth).
 * @param {object} u — plain object or mongoose doc
 */
function customerProfileIsComplete(u) {
    const o = u && typeof u.toObject === 'function' ? u.toObject() : u || {};
    const addr = o.address || {};
    return !!(
        o.firstName &&
        o.lastName &&
        o.phone &&
        o.firebaseUid &&
        !isSyntheticPhoneForUid(o.phone, o.firebaseUid) &&
        isReasonableAdultDob(o.dateOfBirth) &&
        String(addr.street ?? '').trim() &&
        !isPlaceholderAddress(addr.city, addr.country)
    );
}

/**
 * @param {object} u — plain object or mongoose doc
 * @returns {string[]}
 */
function customerProfileMissingFields(u) {
    const o = u && typeof u.toObject === 'function' ? u.toObject() : u || {};
    const missing = [];
    const addr = o.address || {};
    if (!String(o.firstName ?? '').trim()) missing.push('firstName');
    if (!String(o.lastName ?? '').trim()) missing.push('lastName');
    if (!o.phone || isSyntheticPhoneForUid(o.phone, o.firebaseUid)) missing.push('phone');
    if (!isReasonableAdultDob(o.dateOfBirth)) missing.push('dateOfBirth');
    if (!String(addr.street ?? '').trim()) missing.push('address.street');
    if (isPlaceholderAddress(addr.city, addr.country)) {
        if (!String(addr.city ?? '').trim() || String(addr.city).trim().toLowerCase() === 'unknown') {
            missing.push('address.city');
        }
        if (!String(addr.country ?? '').trim() || String(addr.country).trim().toLowerCase() === 'unknown') {
            missing.push('address.country');
        }
    }
    return missing;
}

/**
 * CUSTOMER USER SCHEMA
 * 
 * For users who book vehicles via Flutter app
 * Authentication: Firebase OAuth (no password stored)
 * Profile: Created/Updated via APIs after Firebase login
 * 
 * Role: Fixed as 'customer' - no enum needed
 */
const userSchema = new mongoose.Schema({
    // Firebase Authentication
    firebaseUid: {
        type: String,
        required: [true, 'Firebase UID is required'],
        unique: true,
        index: true
    },

    // Basic Information
    firstName: {
        type: String,
        required: [true, 'First name is required'],
        trim: true,
        maxlength: [50, 'First name cannot exceed 50 characters'],
        index: true
    },
    lastName: {
        type: String,
        required: [true, 'Last name is required'],
        trim: true,
        maxlength: [50, 'Last name cannot exceed 50 characters']
    },
    email: {
        type: String,
        required: [true, 'Email is required'],
        unique: true,
        lowercase: true,
        trim: true,
        // Parity with Flutter `Validators.email` / client portal (plus-aliases, longer TLDs).
        match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email'],
        index: true
    },
    phone: {
        type: String,
        required: [true, 'Phone number is required'],
        match: [/^[0-9]{10,15}$/, 'Please enter a valid phone number'],
        index: true
    },

    // Personal Information
    dateOfBirth: {
        type: Date,
        required: [true, 'Date of birth is required']
    },
    profilePicture: {
        type: String,
        default: null
    },

    // Address
    address: {
        street: { type: String, trim: true },
        city: { type: String, required: true, trim: true, index: true },
        state: { type: String, trim: true },
        country: { type: String, required: true, trim: true },
        zipCode: { type: String, trim: true }
    },

    // Driver's License (for booking eligibility)
    driverLicense: {
        number: { type: String, trim: true, unique: true, sparse: true },
        expiryDate: { type: Date },
        issuingCountry: { type: String, trim: true },
        verified: { type: Boolean, default: false }
    },

    /** National ID (CNIC) — required on the profile for self-drive bookings. */
    cnic: {
        type: String,
        trim: true,
        maxlength: [20, 'CNIC cannot exceed 20 characters'],
        sparse: true
    },

    // Payment Methods
    savedPaymentMethods: [{
        id: { type: String, unique: true, sparse: true },
        type: { type: String, enum: ['card', 'bank'], default: 'card' },
        last4Digits: { type: String },
        isDefault: { type: Boolean, default: false }
    }],

    // Notification Preferences
    notifications: {
        email: { type: Boolean, default: true },
        sms: { type: Boolean, default: true },
        push: { type: Boolean, default: true }
    },

    // Firebase Device Token (for push notifications)
    deviceToken: {
        type: String,
        sparse: true
    },

    // Profile Status
    isProfileComplete: {
        type: Boolean,
        default: false
    },
    isVerified: {
        type: Boolean,
        default: false
    },
    isActive: {
        type: Boolean,
        default: true,
        index: true
    },

    // Account Status
    accountStatus: {
        isSuspended: { type: Boolean, default: false },
        suspensionReason: { type: String },
        suspendedAt: { type: Date }
    },

    // Booking Statistics (embedded for quick access)
    bookingStats: {
        totalBookings: { type: Number, default: 0 },
        completedBookings: { type: Number, default: 0 },
        cancelledBookings: { type: Number, default: 0 },
        totalSpent: { type: Number, default: 0 },
        averageRating: { type: Number, default: 0 }
    },

    // Favorite Vehicles for Quick Access
    favoriteVehicles: [{
        vehicle: { 
            type: mongoose.Schema.Types.ObjectId, 
            ref: 'Vehicle',
            required: true
        },
        addedAt: { 
            type: Date, 
            default: Date.now
        }
    }],

    // Booking history summary (see userBooking.controller create/cancel)
    bookingHistory: [{
        bookingId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Booking'
        },
        vehicleId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Vehicle'
        },
        bookingDate: { type: Date, default: Date.now },
        status: {
            type: String,
            enum: ['active', 'completed', 'cancelled'],
            default: 'active'
        }
    }]
}, {
    timestamps: true
});

// ==================== INDEXES ====================
/**
 * Optimized indexes for frequent queries
 */
userSchema.index({ firebaseUid: 1 });
userSchema.index({ email: 1 });
userSchema.index({ phone: 1 });
userSchema.index({ isActive: 1 });
userSchema.index({ 'address.city': 1 });
userSchema.index({ createdAt: -1 });

// Compound indexes for common queries
userSchema.index({ isActive: 1, isProfileComplete: 1 });
userSchema.index({ firebaseUid: 1, isActive: 1 });

// Favorites index
userSchema.index({ 'favoriteVehicles.vehicle': 1 });
userSchema.index({ firebaseUid: 1, 'favoriteVehicles.vehicle': 1 });

// ==================== MIDDLEWARE ====================

/**
 * Pre-save validation
 * Ensures data consistency before saving
 */
userSchema.pre('save', function () {
    this.isProfileComplete = customerProfileIsComplete(this);
});

// ==================== INSTANCE METHODS ====================

/**
 * Get public user profile (sensitive data removed)
 * @returns {Object} Public user data
 */
userSchema.methods.getPublicProfile = function() {
    const userObj = this.toObject();
    delete userObj.firebaseUid;
    delete userObj.__v;
    return userObj;
};

/**
 * Update booking statistics
 * Called when booking is completed or cancelled
 * @param {Object} bookingData - Booking data {status, amount}
 */
userSchema.methods.updateBookingStats = function(bookingData) {
    this.bookingStats.totalBookings += 1;

    if (bookingData.status === 'completed') {
        this.bookingStats.completedBookings += 1;
        this.bookingStats.totalSpent += bookingData.amount || 0;
    } else if (bookingData.status === 'cancelled') {
        this.bookingStats.cancelledBookings += 1;
    }
};

/**
 * Update user rating
 * @param {number} newRating - New booking rating
 */
userSchema.methods.updateAverageRating = function(newRating) {
    if (this.bookingStats.completedBookings > 0) {
        const total = (this.bookingStats.averageRating * (this.bookingStats.completedBookings - 1)) + newRating;
        this.bookingStats.averageRating = total / this.bookingStats.completedBookings;
    } else {
        this.bookingStats.averageRating = newRating;
    }
};

// ==================== VIRTUALS ====================

/**
 * Virtual for full name
 */
userSchema.virtual('fullName').get(function() {
    return `${this.firstName} ${this.lastName}`;
});

/**
 * Virtual for profile completion percentage
 */
userSchema.virtual('profileCompletionPercentage').get(function() {
    let completedFields = 0;
    const totalFields = 8; // Adjust based on required fields

    if (this.firstName) completedFields++;
    if (this.lastName) completedFields++;
    if (this.phone) completedFields++;
    if (this.address?.city) completedFields++;
    if (this.address?.country) completedFields++;
    if (this.profilePicture) completedFields++;
    if (this.driverLicense?.verified) completedFields++;
    if (this.email) completedFields++;

    return Math.round((completedFields / totalFields) * 100);
});
userSchema.set('toJSON', { virtuals: true });
userSchema.set('toObject', { virtuals: true });

const User = mongoose.model('User', userSchema);
User.customerProfileIsComplete = customerProfileIsComplete;
User.customerProfileMissingFields = customerProfileMissingFields;
User.syntheticPhoneFromFirebaseUid = syntheticPhoneFromFirebaseUid;

module.exports = User;
