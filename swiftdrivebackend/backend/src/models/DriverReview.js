const mongoose = require('mongoose');

/**
 * DriverReview — single rating per (booking, customer) for a chauffeur trip.
 *
 * Mirrors the patterns in ProviderReview: post-save hook recomputes the
 * parent Driver's rating aggregates so list / detail screens always show the
 * latest values without needing a separate aggregation pass.
 */
const driverReviewSchema = new mongoose.Schema({
    driver: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Driver',
        required: [true, 'Driver reference is required'],
        index: true
    },
    serviceProvider: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ServiceProvider',
        required: true,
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
    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5
    },
    comment: {
        type: String,
        required: [true, 'Comment is required'],
        trim: true,
        minlength: [10, 'Comment must be at least 10 characters'],
        maxlength: [1000, 'Comment cannot exceed 1000 characters']
    },
    tags: [{
        type: String,
        enum: ['punctual', 'polite', 'careful_driver', 'knowledgeable', 'clean', 'navigation']
    }],
    status: {
        type: String,
        enum: ['published', 'hidden', 'removed'],
        default: 'published',
        index: true
    }
}, {
    timestamps: true
});

driverReviewSchema.index({ driver: 1, status: 1, createdAt: -1 });
driverReviewSchema.index({ booking: 1, customer: 1 }, { unique: true });

driverReviewSchema.post('save', async function () {
    try {
        const DriverReview = mongoose.model('DriverReview');
        const Driver = mongoose.model('Driver');

        const reviews = await DriverReview.find({
            driver: this.driver,
            status: 'published'
        }).select('rating');

        if (reviews.length === 0) {
            await Driver.findByIdAndUpdate(this.driver, {
                'rating.average': 0,
                'rating.count': 0
            });
            return;
        }

        const sum = reviews.reduce((acc, r) => acc + (r.rating || 0), 0);
        const avg = Math.round((sum / reviews.length) * 10) / 10;

        await Driver.findByIdAndUpdate(this.driver, {
            'rating.average': avg,
            'rating.count': reviews.length
        });
    } catch (error) {
        console.error('Error updating driver rating aggregates:', error);
    }
});

driverReviewSchema.set('toJSON', { virtuals: true });
driverReviewSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('DriverReview', driverReviewSchema);
