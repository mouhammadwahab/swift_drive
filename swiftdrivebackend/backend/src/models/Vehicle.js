const mongoose = require('mongoose');

const vehicleSchema = new mongoose.Schema({
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ServiceProvider',
        required: [true, 'Vehicle must belong to a service provider'],
        index: true
    },
    // Basic Information
    make: {
        type: String,
        required: [true, 'Vehicle make is required'],
        trim: true
    },
    model: {
        type: String,
        required: [true, 'Vehicle model is required'],
        trim: true
    },
    year: {
        type: Number,
        required: [true, 'Vehicle year is required'],
        min: [1900, 'Year must be after 1900'],
        max: [new Date().getFullYear() + 1, 'Year cannot be in the future']
    },
    category: {
        type: String,
        required: [true, 'Vehicle category is required'],
        enum: ['sedan', 'suv', 'hatchback', 'luxury', 'sports', 'van', 'truck', 'electric']
    },
    color: {
        type: String,
        required: true,
        trim: true
    },
    // Registration Details
    registrationNumber: {
        type: String,
        required: [true, 'Registration number is required'],
        unique: true,
        uppercase: true,
        trim: true
    },
    vinNumber: {
        type: String,
        unique: true,
        sparse: true,
        uppercase: true,
        trim: true
    },
    // Specifications
    specifications: {
        transmission: { type: String, enum: ['automatic', 'manual'], required: true },
        fuelType: { type: String, enum: ['petrol', 'diesel', 'electric', 'hybrid'], required: true },
        seatingCapacity: { type: Number, required: true, min: 2, max: 15 },
        mileage: { type: Number, required: true }, // in km/l or km/charge
        engineCapacity: { type: String }, // e.g., "1.5L", "2000cc"
        horsepower: { type: Number },
        doors: { type: Number, min: 2, max: 5 }
    },
    // Features (embedded array)
    features: [{
        type: String,
        enum: ['ac', 'gps', 'bluetooth', 'usb', 'sunroof', 'leather_seats', 'backup_camera', 
               'parking_sensors', 'cruise_control', 'heated_seats', 'child_seat', 'wifi']
    }],
    // Images
    images: [{
        url: { type: String, required: true },
        isPrimary: { type: Boolean, default: false },
        uploadedAt: { type: Date, default: Date.now }
    }],
    // Pricing
    pricing: {
        perDay: { type: Number, required: [true, 'Daily rate is required'], min: 0 },
        perWeek: { type: Number, min: 0 },
        perMonth: { type: Number, min: 0 },
        currency: { type: String, default: 'USD' },
        securityDeposit: { type: Number, required: true, min: 0 }
    },
    // Location
    location: {
        address: { type: String, required: true },
        city: { type: String, required: true, index: true },
        state: { type: String },
        country: { type: String, required: true },
        zipCode: { type: String },
        coordinates: {
            latitude: { type: Number },
            longitude: { type: Number }
        }
    },
    // Availability
    availability: {
        status: { 
            type: String, 
            enum: ['available', 'booked', 'maintenance', 'unavailable'], 
            default: 'available',
            index: true
        },
        availableFrom: { type: Date },
        availableUntil: { type: Date }
    },
    // Approval status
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
        type: String
    },
    // Vehicle condition
    condition: {
        overall: { type: String, enum: ['excellent', 'good', 'fair'], default: 'good' },
        lastInspectionDate: { type: Date },
        nextInspectionDate: { type: Date },
        currentMileage: { type: Number, required: true, min: 0 }
    },
    // Insurance
    insurance: {
        provider: { type: String },
        policyNumber: { type: String },
        expiryDate: { type: Date, required: true },
        coverageType: { type: String }
    },
    // Rating and Reviews
    rating: {
        average: { type: Number, default: 0, min: 0, max: 5 },
        totalReviews: { type: Number, default: 0 }
    },
    // Statistics
    stats: {
        totalBookings: { type: Number, default: 0 },
        totalRevenue: { type: Number, default: 0 },
        totalDays: { type: Number, default: 0 }
    },
    // Active status
    isActive: {
        type: Boolean,
        default: true
    },
    // Chauffeur / with-driver rentals (mobile filter)
    acceptsDriver: {
        type: Boolean,
        default: true
    },
    /** Owner allows renters to settle in cash after the ride (confirmed by host in showroom). */
    acceptsCashSettlement: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

// Compound indexes for optimized queries
vehicleSchema.index({ owner: 1, isActive: 1 });
vehicleSchema.index({ 'location.city': 1, 'availability.status': 1 });
vehicleSchema.index({ category: 1, 'availability.status': 1 });
vehicleSchema.index({ 'pricing.perDay': 1 });
vehicleSchema.index({ approvalStatus: 1, createdAt: -1 });
vehicleSchema.index({ 'rating.average': -1 });

// Text index for search functionality
vehicleSchema.index({ 
    make: 'text', 
    model: 'text', 
    'location.city': 'text',
    category: 'text'
});

// Ensure at least one image is primary
vehicleSchema.pre('save', async function() {
    if (this.images && this.images.length > 0) {
        const hasPrimary = this.images.some(img => img.isPrimary);
        if (!hasPrimary) {
            this.images[0].isPrimary = true;
        }
    }
});

// Virtual for total bookings
vehicleSchema.virtual('bookings', {
    ref: 'Booking',
    localField: '_id',
    foreignField: 'vehicle'
});

vehicleSchema.set('toJSON', { virtuals: true });
vehicleSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Vehicle', vehicleSchema);
