const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
    // References
    booking: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Booking',
        required: [true, 'Booking reference is required'],
        index: true
    },
    vehicle: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Vehicle',
        required: [true, 'Vehicle reference is required'],
        index: true
    },
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'Customer reference is required'],
        index: true
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Owner',
        required: [true, 'Owner reference is required'],
        index: true
    },
    // Review Type
    reviewType: {
        type: String,
        enum: ['vehicle', 'owner', 'customer'],
        required: true
    },
    // Ratings (embedded)
    ratings: {
        overall: { type: Number, required: true, min: 1, max: 5 },
        cleanliness: { type: Number, min: 1, max: 5 },
        condition: { type: Number, min: 1, max: 5 },
        communication: { type: Number, min: 1, max: 5 },
        valueForMoney: { type: Number, min: 1, max: 5 },
        accuracy: { type: Number, min: 1, max: 5 }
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
        minlength: [10, 'Comment must be at least 10 characters'],
        maxlength: [1000, 'Comment cannot exceed 1000 characters']
    },
    // Images (optional)
    images: [{
        url: { type: String },
        uploadedAt: { type: Date, default: Date.now }
    }],
    // Response from owner/customer
    response: {
        comment: { type: String, maxlength: 500 },
        respondedBy: { type: mongoose.Schema.Types.ObjectId, refPath: 'response.respondedByModel' },
        respondedByModel: { type: String, enum: ['Owner', 'User'] },
        respondedAt: { type: Date }
    },
    // Status
    status: {
        type: String,
        enum: ['active', 'hidden', 'flagged', 'removed'],
        default: 'active',
        index: true
    },
    // Moderation
    moderation: {
        isFlagged: { type: Boolean, default: false },
        flaggedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        flaggedAt: { type: Date },
        flagReason: { type: String },
        reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
        reviewedAt: { type: Date },
        moderationAction: { type: String, enum: ['approved', 'hidden', 'removed'] }
    },
    // Helpfulness tracking
    helpful: {
        count: { type: Number, default: 0 },
        users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
    },
    // Verification
    isVerified: {
        type: Boolean,
        default: true // True if user actually completed the booking
    }
}, {
    timestamps: true
});

// Compound indexes
reviewSchema.index({ vehicle: 1, status: 1, createdAt: -1 });
reviewSchema.index({ owner: 1, status: 1 });
reviewSchema.index({ 'ratings.overall': -1 });

// Prevent duplicate reviews for same booking
reviewSchema.index({ booking: 1, customer: 1 }, { unique: true });

// Calculate average rating before saving
reviewSchema.pre('save', function () {
    const ratings = this.ratings;
    const ratingValues = [
        ratings.cleanliness,
        ratings.condition,
        ratings.communication,
        ratings.valueForMoney,
        ratings.accuracy
    ].filter(r => r !== undefined && r !== null);

    if (ratingValues.length > 0) {
        const sum = ratingValues.reduce((a, b) => a + b, 0);
        ratings.overall = Math.round((sum / ratingValues.length) * 10) / 10;
    }
});

// Update vehicle and owner ratings after review is saved
reviewSchema.post('save', async function() {
    try {
        const Review = mongoose.model('Review');
        const Vehicle = mongoose.model('Vehicle');
        const Owner = mongoose.model('Owner');
        
        // Update vehicle rating
        const vehicleReviews = await Review.find({ 
            vehicle: this.vehicle, 
            status: 'active' 
        });
        
        if (vehicleReviews.length > 0) {
            const avgRating = vehicleReviews.reduce((sum, review) => 
                sum + review.ratings.overall, 0) / vehicleReviews.length;
            
            await Vehicle.findByIdAndUpdate(this.vehicle, {
                'rating.average': Math.round(avgRating * 10) / 10,
                'rating.totalReviews': vehicleReviews.length
            });
        }
        
        // Update owner rating
        const ownerReviews = await Review.find({ 
            owner: this.owner, 
            status: 'active' 
        });
        
        if (ownerReviews.length > 0) {
            const avgRating = ownerReviews.reduce((sum, review) => 
                sum + review.ratings.overall, 0) / ownerReviews.length;
            
            await Owner.findByIdAndUpdate(this.owner, {
                'rating.average': Math.round(avgRating * 10) / 10,
                'rating.totalReviews': ownerReviews.length
            });
        }
    } catch (error) {
        console.error('Error updating ratings:', error);
    }
});

reviewSchema.set('toJSON', { virtuals: true });
reviewSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Review', reviewSchema);
