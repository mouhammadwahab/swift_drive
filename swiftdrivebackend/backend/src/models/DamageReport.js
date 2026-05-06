const mongoose = require('mongoose');

const damageReportSchema = new mongoose.Schema({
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
        required: [true, 'Customer reference is required']
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Owner',
        required: [true, 'Owner reference is required'],
        index: true
    },
    // Report Details
    reportNumber: {
        type: String,
        unique: true,
        required: true
    },
    reportDate: {
        type: Date,
        default: Date.now,
        index: true
    },
    reportType: {
        type: String,
        enum: ['pre_rental', 'post_rental', 'during_rental'],
        required: true
    },
    // Detection Status
    detectionStatus: {
        type: String,
        enum: ['pending', 'processing', 'completed', 'failed'],
        default: 'pending',
        index: true
    },
    // AI Model Information
    aiModelInfo: {
        modelVersion: { type: String },
        processingTime: { type: Number }, // in seconds
        confidence: { type: Number, min: 0, max: 100 },
        processedAt: { type: Date }
    },
    // Detected Damages (embedded array)
    damages: [{
        damageId: { type: String, default: () => new mongoose.Types.ObjectId().toString() },
        type: { 
            type: String, 
            enum: ['scratch', 'dent', 'crack', 'paint_damage', 'broken_part', 'interior_damage', 'other'],
            required: true
        },
        severity: { 
            type: String, 
            enum: ['minor', 'moderate', 'major', 'severe'],
            required: true
        },
        location: { 
            type: String,
            enum: ['front_bumper', 'rear_bumper', 'hood', 'roof', 'door_left', 'door_right', 
                   'fender_left', 'fender_right', 'windshield', 'rear_window', 'side_mirror', 
                   'headlight', 'taillight', 'interior', 'wheel', 'other'],
            required: true
        },
        description: { type: String, maxlength: 500 },
        // Images specific to this damage
        images: [{
            original: { type: String, required: true },
            annotated: { type: String }, // Image with AI annotations
            thumbnail: { type: String },
            uploadedAt: { type: Date, default: Date.now }
        }],
        // AI Detection details
        aiDetection: {
            confidence: { type: Number, min: 0, max: 100 },
            boundingBox: {
                x: { type: Number },
                y: { type: Number },
                width: { type: Number },
                height: { type: Number }
            },
            detectedAt: { type: Date }
        },
        // Cost estimation
        estimatedCost: {
            min: { type: Number, min: 0 },
            max: { type: Number, min: 0 },
            currency: { type: String, default: 'USD' }
        },
        // Verification by human
        verified: {
            isVerified: { type: Boolean, default: false },
            verifiedBy: { type: mongoose.Schema.Types.ObjectId, refPath: 'damages.verified.verifiedByModel' },
            verifiedByModel: { type: String, enum: ['Owner', 'Admin'] },
            verifiedAt: { type: Date },
            actualCost: { type: Number }
        }
    }],
    // Overall Assessment
    assessment: {
        totalDamages: { type: Number, default: 0 },
        totalEstimatedCost: { type: Number, default: 0 },
        responsibility: { 
            type: String, 
            enum: ['customer', 'owner', 'shared', 'undetermined', 'none'],
            default: 'undetermined'
        },
        notes: { type: String, maxlength: 1000 }
    },
    // Status and Resolution
    status: {
        type: String,
        enum: ['pending_review', 'under_review', 'disputed', 'resolved', 'closed'],
        default: 'pending_review',
        index: true
    },
    resolution: {
        resolvedBy: { type: mongoose.Schema.Types.ObjectId, refPath: 'resolution.resolvedByModel' },
        resolvedByModel: { type: String, enum: ['Owner', 'Admin'] },
        resolvedAt: { type: Date },
        finalCost: { type: Number },
        chargedTo: { type: String, enum: ['customer', 'owner', 'insurance', 'none'] },
        paymentStatus: { type: String, enum: ['pending', 'paid', 'waived'], default: 'pending' },
        resolutionNotes: { type: String }
    },
    // Dispute Information
    dispute: {
        isDisputed: { type: Boolean, default: false },
        disputedBy: { type: mongoose.Schema.Types.ObjectId, refPath: 'dispute.disputedByModel' },
        disputedByModel: { type: String, enum: ['User', 'Owner'] },
        disputedAt: { type: Date },
        reason: { type: String },
        evidence: [{
            type: { type: String, enum: ['image', 'document', 'video'] },
            url: { type: String },
            description: { type: String },
            uploadedAt: { type: Date, default: Date.now }
        }],
        adminReview: {
            reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
            reviewedAt: { type: Date },
            decision: { type: String, enum: ['upheld', 'overturned', 'partial'] },
            notes: { type: String }
        }
    },
    // Notifications sent
    notificationsSent: [{
        recipient: { type: String, enum: ['customer', 'owner', 'admin'] },
        type: { type: String },
        sentAt: { type: Date, default: Date.now }
    }]
}, {
    timestamps: true
});

// Indexes
damageReportSchema.index({ vehicle: 1, reportDate: -1 });
damageReportSchema.index({ owner: 1, status: 1 });
damageReportSchema.index({ status: 1, createdAt: -1 });
damageReportSchema.index({ 'damages.severity': 1 });

// Pre-save middleware to generate report number and calculate totals
damageReportSchema.pre('save', async function () {
    if (!this.reportNumber) {
        const count = await mongoose.model('DamageReport').countDocuments();
        this.reportNumber = `DR${Date.now()}${(count + 1).toString().padStart(4, '0')}`;
    }

    // Calculate total damages and cost
    this.assessment.totalDamages = this.damages.length;
    this.assessment.totalEstimatedCost = this.damages.reduce((sum, damage) => {
        return sum + (damage.estimatedCost?.max || 0);
    }, 0);
});

// Virtual for high severity damages count
damageReportSchema.virtual('criticalDamagesCount').get(function() {
    return this.damages.filter(d => d.severity === 'major' || d.severity === 'severe').length;
});

damageReportSchema.set('toJSON', { virtuals: true });
damageReportSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('DamageReport', damageReportSchema);
