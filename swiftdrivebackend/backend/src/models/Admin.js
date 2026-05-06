const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const adminSchema = new mongoose.Schema({
    firstName: {
        type: String,
        required: [true, 'First name is required'],
        trim: true,
        maxlength: [50, 'First name cannot exceed 50 characters']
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
        match: [/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
    },
    password: {
        type: String,
        required: [true, 'Password is required'],
        minlength: [8, 'Password must be at least 8 characters'],
        select: false
    },
    phone: {
        type: String,
        required: [true, 'Phone number is required'],
        match: [/^[0-9]{10,15}$/, 'Please enter a valid phone number']
    },
    role: {
        type: String,
        default: 'admin',
        immutable: true
    },
    profilePicture: {
        type: String,
        default: null
    },
    // Admin level permissions
    permissions: {
        manageUsers: { type: Boolean, default: true },
        manageOwners: { type: Boolean, default: true },
        manageVehicles: { type: Boolean, default: true },
        manageBookings: { type: Boolean, default: true },
        viewReports: { type: Boolean, default: true },
        managePayments: { type: Boolean, default: true },
        manageDamageReports: { type: Boolean, default: true },
        systemSettings: { type: Boolean, default: false }, // Only super admin
        manageAdmins: { type: Boolean, default: false } // Only super admin
    },
    adminLevel: {
        type: String,
        enum: ['super_admin', 'admin', 'moderator'],
        default: 'admin'
    },
    isActive: {
        type: Boolean,
        default: true
    },
    // Activity tracking
    lastLogin: {
        type: Date
    },
    loginHistory: [{
        timestamp: { type: Date, default: Date.now },
        ipAddress: { type: String },
        userAgent: { type: String }
    }],
    // Activity logs (embedded for quick access to recent activities)
    recentActivities: [{
        action: { type: String }, // e.g., 'approved_vehicle', 'suspended_user'
        targetType: { type: String }, // e.g., 'vehicle', 'user', 'booking'
        targetId: { type: mongoose.Schema.Types.ObjectId },
        description: { type: String },
        timestamp: { type: Date, default: Date.now }
    }],
    // Notifications preferences
    notifications: {
        email: { type: Boolean, default: true },
        newRegistrations: { type: Boolean, default: true },
        vehicleApprovals: { type: Boolean, default: true },
        damageReports: { type: Boolean, default: true },
        systemAlerts: { type: Boolean, default: true }
    },
    // Firebase Device Token (for push notifications)
    deviceToken: {
        type: String,
        sparse: true
    },
    resetPasswordToken: String,
    resetPasswordExpire: Date
}, {
    timestamps: true
});

// Indexes
adminSchema.index({ email: 1 }, { unique: true });
adminSchema.index({ isActive: 1 });
adminSchema.index({ adminLevel: 1 });
adminSchema.index({ lastLogin: -1 });

// Limit recent activities to last 50
adminSchema.pre('save', function() {
    if (this.recentActivities && this.recentActivities.length > 50) {
        this.recentActivities = this.recentActivities.slice(-50);
    }
});

// ==================== MIDDLEWARE ====================

/**
 * Pre-save middleware - handles password hashing
 * Best Practice: Single pre-save hook with proper error handling
 */
adminSchema.pre('save', async function() {
    // Hash password only if modified
    if (this.isModified('password')) {
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
    }
});

// ==================== INSTANCE METHODS ====================

/**
 * Compare entered password with hashed password
 * @param {string} enteredPassword - Plain text password to compare
 * @returns {Promise<boolean>} - Returns true if passwords match
 */
adminSchema.methods.comparePassword = async function(enteredPassword) {
    try {
        return await bcrypt.compare(enteredPassword, this.password);
    } catch (error) {
        throw new Error('Password comparison failed');
    }
};

// ==================== VIRTUALS ====================

/**
 * Virtual property for full name
 */
adminSchema.virtual('fullName').get(function() {
    return `${this.firstName} ${this.lastName}`;
});

// Ensure virtuals are included in JSON
adminSchema.set('toJSON', { virtuals: true });
adminSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Admin', adminSchema);
