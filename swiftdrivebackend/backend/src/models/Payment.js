const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
    // References
    booking: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Booking',
        required: [true, 'Booking reference is required'],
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
        ref: 'ServiceProvider',
        required: [true, 'Service provider reference is required'],
        index: true
    },
    // Payment Details
    paymentNumber: {
        type: String,
        unique: true,
        required: true
    },
    amount: {
        type: Number,
        required: [true, 'Payment amount is required'],
        min: 0
    },
    currency: {
        type: String,
        default: 'USD',
        uppercase: true
    },
    // Payment breakdown
    breakdown: {
        rentalAmount: { type: Number, required: true },
        securityDeposit: { type: Number, default: 0 },
        tax: { type: Number, default: 0 },
        serviceFee: { type: Number, default: 0 },
        discount: { type: Number, default: 0 },
        damageCharges: { type: Number, default: 0 },
        lateFees: { type: Number, default: 0 }
    },
    // Payment Method
    paymentMethod: {
        type: { type: String, enum: ['card', 'bank_transfer', 'cash', 'wallet'], required: true },
        cardDetails: {
            last4: { type: String },
            brand: { type: String },
            expiryMonth: { type: Number },
            expiryYear: { type: Number }
        },
        bankDetails: {
            accountNumber: { type: String },
            bankName: { type: String }
        }
    },
    // Transaction Information
    transactionId: {
        type: String,
        index: true
    },
    stripePaymentIntentId: {
        type: String,
        sparse: true,
        unique: true,
        index: true
    },
    stripeCustomerId: {
        type: String
    },
    paymentGateway: {
        type: String,
        enum: ['stripe', 'paypal', 'razorpay', 'manual'],
        required: true
    },
    gatewayResponse: {
        type: mongoose.Schema.Types.Mixed // Store raw gateway response
    },
    // Status
    status: {
        type: String,
        enum: ['pending', 'processing', 'completed', 'failed', 'refunded', 'partially_refunded', 'cancelled'],
        default: 'pending',
        index: true
    },
    paymentDate: {
        type: Date
    },
    // Refund Information
    refund: {
        amount: { type: Number, default: 0 },
        reason: { type: String },
        refundedAt: { type: Date },
        refundTransactionId: { type: String },
        status: { type: String, enum: ['pending', 'processed', 'failed'] }
    },
    // Security Deposit
    securityDeposit: {
        amount: { type: Number, default: 0 },
        status: { type: String, enum: ['held', 'released', 'partially_released', 'forfeited'], default: 'held' },
        releaseDate: { type: Date },
        amountReleased: { type: Number, default: 0 },
        amountForfeited: { type: Number, default: 0 },
        forfeitureReason: { type: String }
    },
    // Payout to owner
    payout: {
        amount: { type: Number },
        status: { type: String, enum: ['pending', 'processing', 'completed', 'failed'], default: 'pending' },
        scheduledDate: { type: Date },
        completedDate: { type: Date },
        transactionId: { type: String },
        platformFee: { type: Number, default: 0 }
    },
    // Receipt
    receipt: {
        receiptNumber: { type: String },
        receiptUrl: { type: String },
        generatedAt: { type: Date }
    },
    // Additional metadata
    metadata: {
        ipAddress: { type: String },
        userAgent: { type: String },
        deviceType: { type: String }
    },
    // Error handling
    errorDetails: {
        code: { type: String },
        message: { type: String },
        timestamp: { type: Date }
    }
}, {
    timestamps: true
});

// Indexes
paymentSchema.index({ customer: 1, status: 1 });
paymentSchema.index({ owner: 1, 'payout.status': 1 });
paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ paymentDate: -1 });

// Generate before validation so `required: true` on paymentNumber passes (validate runs before `save`).
paymentSchema.pre('validate', async function () {
    if (!this.paymentNumber) {
        const count = await this.constructor.countDocuments();
        this.paymentNumber = `PAY${Date.now()}${(count + 1).toString().padStart(4, '0')}`;
    }
    if (!this.receipt) {
        this.receipt = {};
    }
    if (!this.receipt.receiptNumber) {
        this.receipt.receiptNumber = `RCP${this.paymentNumber}`;
    }
});

// Method to process refund
paymentSchema.methods.processRefund = async function(amount, reason) {
    this.refund.amount = amount;
    this.refund.reason = reason;
    this.refund.status = 'pending';
    
    if (amount === this.amount) {
        this.status = 'refunded';
    } else {
        this.status = 'partially_refunded';
    }
    
    await this.save();
};

// Method to release security deposit
paymentSchema.methods.releaseSecurityDeposit = async function(amountToRelease) {
    this.securityDeposit.amountReleased += amountToRelease;
    this.securityDeposit.releaseDate = new Date();
    
    if (this.securityDeposit.amountReleased >= this.securityDeposit.amount) {
        this.securityDeposit.status = 'released';
    } else {
        this.securityDeposit.status = 'partially_released';
    }
    
    await this.save();
};

paymentSchema.set('toJSON', { virtuals: true });
paymentSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Payment', paymentSchema);
