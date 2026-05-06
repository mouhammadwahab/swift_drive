const mongoose = require('mongoose');

const providerReviewSchema = new mongoose.Schema({
    // References
    serviceProvider: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ServiceProvider',
        required: [true, 'Service provider reference is required'],
        index: true
    },
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'Customer reference is required'],
        index: true
    },
    booking: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Booking',
        required: [true, 'Booking reference is required'],
        index: true
    },
    vehicle: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Vehicle'
    },
    // Detailed Ratings (embedded)
    ratings: {
        overall: { 
            type: Number, 
            required: true, 
            min: 1, 
            max: 5 
        },
        serviceQuality: { 
            type: Number, 
            min: 1, 
            max: 5,
            required: true 
        },
        vehicleCondition: { 
            type: Number, 
            min: 1, 
            max: 5,
            required: true 
        },
        communication: { 
            type: Number, 
            min: 1, 
            max: 5,
            required: true 
        },
        valueForMoney: { 
            type: Number, 
            min: 1, 
            max: 5,
            required: true 
        },
        cleanliness: { 
            type: Number, 
            min: 1, 
            max: 5,
            required: true 
        },
        professionalism: { 
            type: Number, 
            min: 1, 
            max: 5,
            required: true 
        }
    },
    // Review Content
    title: {
        type: String,
        trim: true,
        maxlength: [100, 'Title cannot exceed 100 characters']
    },
    comment: {
        type: String,
        required: [true, 'Review comment is required'],
        trim: true,
        minlength: [20, 'Comment must be at least 20 characters'],
        maxlength: [1500, 'Comment cannot exceed 1500 characters']
    },
    // Pros and Cons
    pros: [{
        type: String,
        maxlength: 200
    }],
    cons: [{
        type: String,
        maxlength: 200
    }],
    // Would Recommend
    wouldRecommend: {
        type: Boolean,
        required: true
    },
    // Images (optional)
    images: [{
        url: { type: String },
        caption: { type: String, maxlength: 200 },
        uploadedAt: { type: Date, default: Date.now }
    }],
    // Provider Response
    providerResponse: {
        comment: { type: String, maxlength: 1000 },
        respondedAt: { type: Date },
        respondedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceProvider' }
    },
    // Status
    status: {
        type: String,
        enum: ['pending', 'published', 'hidden', 'flagged', 'removed'],
        default: 'published',
        index: true
    },
    // Verification
    isVerified: {
        type: Boolean,
        default: true // True if customer actually completed the booking
    },
    verifiedPurchase: {
        type: Boolean,
        default: true
    },
    // Moderation
    moderation: {
        isFlagged: { type: Boolean, default: false },
        flaggedBy: [{ 
            user: { type: mongoose.Schema.Types.ObjectId },
            reason: { type: String },
            flaggedAt: { type: Date, default: Date.now }
        }],
        reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
        reviewedAt: { type: Date },
        moderationAction: { type: String, enum: ['approved', 'hidden', 'removed', 'pending'] },
        moderationNotes: { type: String }
    },
    // Helpfulness tracking
    helpful: {
        count: { type: Number, default: 0 },
        users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
    },
    notHelpful: {
        count: { type: Number, default: 0 },
        users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
    },
    // Tags/Categories
    tags: [{
        type: String,
        enum: ['excellent_service', 'great_communication', 'clean_vehicle', 'on_time', 
               'professional', 'good_value', 'would_rent_again', 'poor_condition', 
               'late_delivery', 'hidden_charges', 'unresponsive']
    }],
    // Booking details snapshot (for context)
    bookingSnapshot: {
        startDate: { type: Date },
        endDate: { type: Date },
        totalAmount: { type: Number },
        vehicleModel: { type: String },
        rentalDuration: { type: Number } // in days
    }
}, {
    timestamps: true
});

// Indexes for optimized queries
providerReviewSchema.index({ serviceProvider: 1, status: 1, createdAt: -1 });
providerReviewSchema.index({ 'ratings.overall': -1 });
providerReviewSchema.index({ status: 1, createdAt: -1 });
providerReviewSchema.index({ wouldRecommend: 1 });

// Prevent duplicate reviews for same booking
providerReviewSchema.index({ booking: 1, customer: 1 }, { unique: true });

// Calculate overall rating before saving
providerReviewSchema.pre('save', function () {
    const ratings = this.ratings;
    const ratingValues = [
        ratings.serviceQuality,
        ratings.vehicleCondition,
        ratings.communication,
        ratings.valueForMoney,
        ratings.cleanliness,
        ratings.professionalism
    ].filter(r => r !== undefined && r !== null);

    if (ratingValues.length > 0) {
        const sum = ratingValues.reduce((a, b) => a + b, 0);
        ratings.overall = Math.round((sum / ratingValues.length) * 10) / 10;
    }
});

// Update service provider ratings after review is saved
providerReviewSchema.post('save', async function() {
    try {
        const ProviderReview = mongoose.model('ProviderReview');
        const ServiceProvider = mongoose.model('ServiceProvider');
        
        // Get all published reviews for this provider
        const reviews = await ProviderReview.find({ 
            serviceProvider: this.serviceProvider, 
            status: 'published' 
        });
        
        if (reviews.length > 0) {
            // Calculate averages for each rating category
            const avgOverall = reviews.reduce((sum, r) => sum + r.ratings.overall, 0) / reviews.length;
            const avgService = reviews.reduce((sum, r) => sum + r.ratings.serviceQuality, 0) / reviews.length;
            const avgVehicle = reviews.reduce((sum, r) => sum + r.ratings.vehicleCondition, 0) / reviews.length;
            const avgComm = reviews.reduce((sum, r) => sum + r.ratings.communication, 0) / reviews.length;
            const avgValue = reviews.reduce((sum, r) => sum + r.ratings.valueForMoney, 0) / reviews.length;
            
            await ServiceProvider.findByIdAndUpdate(this.serviceProvider, {
                'rating.overall': Math.round(avgOverall * 10) / 10,
                'rating.serviceQuality': Math.round(avgService * 10) / 10,
                'rating.vehicleCondition': Math.round(avgVehicle * 10) / 10,
                'rating.communication': Math.round(avgComm * 10) / 10,
                'rating.valueForMoney': Math.round(avgValue * 10) / 10,
                'rating.totalReviews': reviews.length
            });
        }
    } catch (error) {
        console.error('Error updating provider ratings:', error);
    }
});

// Method to mark as helpful
providerReviewSchema.methods.markHelpful = async function(userId) {
    if (!this.helpful.users.includes(userId)) {
        // Remove from not helpful if exists
        this.notHelpful.users = this.notHelpful.users.filter(id => id.toString() !== userId.toString());
        this.notHelpful.count = Math.max(0, this.notHelpful.count - 1);
        
        // Add to helpful
        this.helpful.users.push(userId);
        this.helpful.count += 1;
        await this.save();
    }
};

// Method to mark as not helpful
providerReviewSchema.methods.markNotHelpful = async function(userId) {
    if (!this.notHelpful.users.includes(userId)) {
        // Remove from helpful if exists
        this.helpful.users = this.helpful.users.filter(id => id.toString() !== userId.toString());
        this.helpful.count = Math.max(0, this.helpful.count - 1);
        
        // Add to not helpful
        this.notHelpful.users.push(userId);
        this.notHelpful.count += 1;
        await this.save();
    }
};

// Virtual for net helpfulness score
providerReviewSchema.virtual('helpfulnessScore').get(function() {
    return this.helpful.count - this.notHelpful.count;
});

providerReviewSchema.set('toJSON', { virtuals: true });
providerReviewSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('ProviderReview', providerReviewSchema);
