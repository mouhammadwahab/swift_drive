const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ownerSchema = new mongoose.Schema({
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
    address: {
        street: { type: String, trim: true },
        city: { type: String, required: true, trim: true },
        state: { type: String, trim: true },
        country: { type: String, required: true, trim: true },
        zipCode: { type: String, trim: true }
    },
    profilePicture: {
        type: String,
        default: null
    },
    role: {
        type: String,
        default: 'owner',
        immutable: true
    },
    // Business Information
    businessInfo: {
        businessName: { type: String, trim: true },
        businessType: { type: String, enum: ['individual', 'company'], default: 'individual' },
        registrationNumber: { type: String, trim: true },
        taxId: { type: String, trim: true }
    },
    // Bank Details for payments
    bankDetails: {
        accountHolderName: { type: String, trim: true },
        accountNumber: { type: String, trim: true },
        bankName: { type: String, trim: true },
        routingNumber: { type: String, trim: true },
        verified: { type: Boolean, default: false }
    },
    // Verification status
    isVerified: {
        type: Boolean,
        default: false
    },
    verificationDocuments: [{
        documentType: { type: String, enum: ['id_card', 'driving_license', 'business_registration', 'tax_document'] },
        documentUrl: { type: String },
        uploadedAt: { type: Date, default: Date.now },
        verified: { type: Boolean, default: false }
    }],
    isActive: {
        type: Boolean,
        default: true
    },
    // Fleet information
    totalVehicles: {
        type: Number,
        default: 0
    },
    activeVehicles: {
        type: Number,
        default: 0
    },
    // Embedded vehicle IDs for quick access
    vehicles: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Vehicle'
    }],
    // Revenue tracking
    totalEarnings: {
        type: Number,
        default: 0
    },
    pendingPayouts: {
        type: Number,
        default: 0
    },
    // Ratings and reviews
    rating: {
        average: { type: Number, default: 0, min: 0, max: 5 },
        totalReviews: { type: Number, default: 0 }
    },
    // Notification preferences
    notifications: {
        email: { type: Boolean, default: true },
        sms: { type: Boolean, default: true },
        bookingAlerts: { type: Boolean, default: true },
        damageAlerts: { type: Boolean, default: true }
    },
    // Account status
    accountStatus: {
        isSuspended: { type: Boolean, default: false },
        suspensionReason: { type: String },
        suspendedAt: { type: Date }
    },
    resetPasswordToken: String,
    resetPasswordExpire: Date,
    verificationToken: String,
    verificationTokenExpire: Date
}, {
    timestamps: true
});

// Indexes
ownerSchema.index({ email: 1 }, { unique: true });
ownerSchema.index({ isVerified: 1, isActive: 1 });
ownerSchema.index({ phone: 1 });
ownerSchema.index({ 'businessInfo.businessName': 1 });
ownerSchema.index({ rating: -1 });

// ==================== MIDDLEWARE ====================

/**
 * Pre-save middleware - handles password hashing
 * Best Practice: Single pre-save hook with proper error handling
 */
ownerSchema.pre('save', async function() {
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
ownerSchema.methods.comparePassword = async function(enteredPassword) {
    try {
        return await bcrypt.compare(enteredPassword, this.password);
    } catch (error) {
        throw new Error('Password comparison failed');
    }
};

// Virtual for full name
ownerSchema.virtual('fullName').get(function() {
    return `${this.firstName} ${this.lastName}`;
});

// Ensure virtuals are included in JSON
ownerSchema.set('toJSON', { virtuals: true });
ownerSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Owner', ownerSchema);
