const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
    // References
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'Customer is required'],
        index: true
    },
    vehicle: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Vehicle',
        required: [true, 'Vehicle is required'],
        index: true
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ServiceProvider',
        required: [true, 'Service provider is required'],
        index: true
    },
    // Booking Details
    bookingNumber: {
        type: String,
        unique: true,
        required: true,
        index: true
    },
    startDate: {
        type: Date,
        required: [true, 'Start date is required'],
        index: true
    },
    endDate: {
        type: Date,
        required: [true, 'End date is required'],
        index: true
    },
    actualReturnDate: {
        type: Date
    },
    // Status
    status: {
        type: String,
        enum: [
            'pending',
            'confirmed',
            'active',
            'awaiting_return_inspection',
            'completed',
            'cancelled',
            'overdue'
        ],
        default: 'pending',
        index: true
    },
    /** Matches app: self-drive vs chauffeur (with driver). */
    rentalType: {
        type: String,
        enum: ['self', 'chauffeur'],
        default: 'self',
        index: true
    },
    /** Owner-managed driver assigned to a chauffeur booking. */
    assignedDriver: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Driver',
        index: true
    },
    /** True after the customer submits a DriverReview for this booking. */
    driverReviewed: {
        type: Boolean,
        default: false
    },
    // Pricing breakdown (embedded)
    pricing: {
        dailyRate: { type: Number, required: true },
        numberOfDays: { type: Number, required: true },
        subtotal: { type: Number, required: true },
        tax: { type: Number, default: 0 },
        serviceFee: { type: Number, default: 0 },
        securityDeposit: { type: Number, required: true },
        discount: { type: Number, default: 0 },
        total: { type: Number, required: true },
        currency: { type: String, default: 'USD' }
    },
    // Payment Information (embedded)
    payment: {
        status: { 
            type: String, 
            enum: ['pending', 'paid', 'failed', 'refunded', 'partially_refunded'], 
            default: 'pending',
            index: true
        },
        method: { type: String, enum: ['card', 'bank', 'cash', 'wallet'] },
        transactionId: { type: String },
        paidAt: { type: Date },
        refundAmount: { type: Number, default: 0 },
        refundedAt: { type: Date }
    },
    // Pickup and Return Details
    pickup: {
        location: { type: String, required: true },
        date: { type: Date, required: true },
        time: { type: String, required: true },
        actualDate: { type: Date },
        completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
    },
    return: {
        location: { type: String, required: true },
        date: { type: Date, required: true },
        time: { type: String, required: true },
        actualDate: { type: Date },
        completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
    },
    // Vehicle Inspection (embedded)
    inspection: {
        preRental: {
            images: [{ 
                url: String,
                /** AI overlay (ai-fyp annotated_image) uploaded to Cloudinary */
                annotatedUrl: { type: String },
                /** Per-image validation snapshot from ai-fyp /analyze (when accepted) */
                aiValidation: { type: mongoose.Schema.Types.Mixed },
                uploadedAt: { type: Date, default: Date.now },
                uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
            }],
            notes: { type: String },
            fuelLevel: { type: Number, min: 0, max: 100 },
            mileage: { type: Number },
            completedAt: { type: Date },
            completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
        },
        postRental: {
            images: [{ 
                url: String,
                annotatedUrl: { type: String },
                aiValidation: { type: mongoose.Schema.Types.Mixed },
                uploadedAt: { type: Date, default: Date.now },
                uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
            }],
            notes: { type: String },
            fuelLevel: { type: Number, min: 0, max: 100 },
            mileage: { type: Number },
            completedAt: { type: Date },
            completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
        }
    },
    // Damage Detection
    damageDetection: {
        required: { type: Boolean, default: false },
        completed: { type: Boolean, default: false },
        reportId: { type: mongoose.Schema.Types.ObjectId, ref: 'DamageReport' },
        // Store AI detections for comparison
        preRentalDetections: [{
            class: { type: String },
            confidence: { type: Number },
            bbox: { type: mongoose.Schema.Types.Mixed }
        }],
        postRentalDetections: [{
            class: { type: String },
            confidence: { type: Number },
            bbox: { type: mongoose.Schema.Types.Mixed }
        }],
        // Comparison results (summary + raw lists for API / Flutter)
        comparison: {
            summary: {
                totalPreRental: { type: Number },
                totalPostRental: { type: Number },
                newDamagesCount: { type: Number },
                existingDamagesCount: { type: Number },
                hasNewDamage: { type: Boolean }
            },
            comparedAt: { type: Date },
            newDamages: [{ type: mongoose.Schema.Types.Mixed }],
            existingDamages: [{ type: mongoose.Schema.Types.Mixed }],
            possiblyRepaired: [{ type: mongoose.Schema.Types.Mixed }]
        },
        // New damages found
        damages: [{
            type: { type: String, enum: ['scratch', 'dent', 'crack', 'paint_damage', 'broken_part', 'interior_damage', 'other'] },
            severity: { type: String, enum: ['minor', 'moderate', 'major', 'severe'] },
            location: { type: String },
            imageUrl: { type: String },
            aiConfidence: { type: Number, min: 0, max: 100 },
            estimatedCost: { type: Number }
        }],
        humanReadableSummary: { type: String },
        humanReadableDamages: [{ type: String }],
        /** Set-level same-vehicle advisory from ai-fyp POST /verify-same-vehicle */
        vehicleVerification: { type: mongoose.Schema.Types.Mixed }
    },
    // Additional Information
    specialRequests: {
        type: String,
        maxlength: 500
    },
    // Cancellation details
    cancellation: {
        cancelledBy: { type: mongoose.Schema.Types.ObjectId, refPath: 'cancellation.cancelledByModel' },
        cancelledByModel: { type: String, enum: ['User', 'ServiceProvider', 'Admin'] },
        cancelledAt: { type: Date },
        reason: { type: String },
        refundAmount: { type: Number }
    },
    // Extensions
    extensions: [{
        requestedEndDate: { type: Date },
        approvedEndDate: { type: Date },
        additionalCost: { type: Number },
        status: { type: String, enum: ['pending', 'approved', 'rejected'] },
        requestedAt: { type: Date, default: Date.now }
    }],
    // Notifications sent (embedded for tracking)
    notifications: [{
        type: { type: String, enum: ['booking_confirmed', 'pickup_reminder', 'return_reminder', 'damage_detected', 'payment_received'] },
        sentAt: { type: Date, default: Date.now },
        recipient: { type: String, enum: ['customer', 'owner', 'both'] }
    }]
}, {
    timestamps: true
});

// Compound indexes for optimized queries
bookingSchema.index({ customer: 1, status: 1 });
bookingSchema.index({ vehicle: 1, startDate: 1, endDate: 1 });
bookingSchema.index({ owner: 1, status: 1 });
bookingSchema.index({ status: 1, startDate: 1 });
bookingSchema.index({ 'payment.status': 1 });
bookingSchema.index({ startDate: 1, endDate: 1 });

// Pre-save middleware to generate booking number
bookingSchema.pre('save', async function () {
    if (!this.bookingNumber) {
        const count = await mongoose.model('Booking').countDocuments();
        this.bookingNumber = `BK${Date.now()}${(count + 1).toString().padStart(4, '0')}`;
    }
});

// Virtual for duration
bookingSchema.virtual('duration').get(function() {
    if (this.startDate && this.endDate) {
        const diff = this.endDate - this.startDate;
        return Math.ceil(diff / (1000 * 60 * 60 * 24));
    }
    return 0;
});

// Virtual to check if booking is overdue
bookingSchema.virtual('isOverdue').get(function() {
    return this.status === 'active' && new Date() > this.endDate && !this.actualReturnDate;
});

bookingSchema.set('toJSON', { virtuals: true });
bookingSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Booking', bookingSchema);
