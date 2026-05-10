const mongoose = require('mongoose');

/**
 * Driver — owned by a ServiceProvider (showroom).
 *
 * Driver records are managed by the showroom owner from the client portal:
 * no driver-side login or app. Customers see active drivers when booking
 * chauffeur rentals, choose one, and rate them after the trip; ratings flow
 * back here via DriverReview's post-save hook.
 */
const driverSchema = new mongoose.Schema({
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ServiceProvider',
        required: [true, 'Owner (service provider) is required'],
        index: true
    },
    firstName: {
        type: String,
        required: [true, 'First name is required'],
        trim: true,
        maxlength: 80
    },
    lastName: {
        type: String,
        trim: true,
        maxlength: 80,
        default: ''
    },
    phone: {
        type: String,
        required: [true, 'Phone is required'],
        trim: true,
        maxlength: 32
    },
    email: {
        type: String,
        trim: true,
        lowercase: true,
        maxlength: 120
    },
    licenseNumber: {
        type: String,
        required: [true, 'License number is required'],
        trim: true,
        maxlength: 64
    },
    licenseExpiry: {
        type: Date
    },
    photo: {
        url: { type: String },
        publicId: { type: String }
    },
    bio: {
        type: String,
        maxlength: 500,
        default: ''
    },
    experienceYears: {
        type: Number,
        min: 0,
        max: 80,
        default: 0
    },
    languages: [{
        type: String,
        trim: true,
        maxlength: 32
    }],
    /**
     * Optional per-driver daily rate override in PKR. When unset the booking
     * flow falls back to the showroom-wide chauffeur add-on (currently
     * 7000 PKR/day in the mobile UI).
     */
    dailyRate: {
        type: Number,
        min: 0
    },
    status: {
        type: String,
        enum: ['active', 'inactive', 'archived'],
        default: 'active',
        index: true
    },
    /** Admin must approve before the driver appears in the marketplace / booking picker. */
    approvalStatus: {
        type: String,
        enum: ['pending', 'approved', 'rejected'],
        default: 'pending',
        index: true
    },
    approvedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Admin'
    },
    approvedAt: {
        type: Date
    },
    rejectionReason: {
        type: String,
        maxlength: 500
    },
    rating: {
        average: { type: Number, default: 0, min: 0, max: 5 },
        count: { type: Number, default: 0, min: 0 }
    }
}, {
    timestamps: true
});

driverSchema.index({ owner: 1, status: 1 });
driverSchema.index({ owner: 1, approvalStatus: 1 });
driverSchema.index({ approvalStatus: 1, createdAt: -1 });
driverSchema.index({ owner: 1, 'rating.average': -1 });

driverSchema.virtual('fullName').get(function () {
    const parts = [this.firstName, this.lastName].filter((p) => typeof p === 'string' && p.trim().length > 0);
    return parts.join(' ').trim();
});

driverSchema.set('toJSON', { virtuals: true });
driverSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Driver', driverSchema);
