const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
    // Recipient
    recipient: {
        id: { 
            type: mongoose.Schema.Types.ObjectId, 
            required: true,
            index: true
        },
        model: { 
            type: String, 
            enum: ['User', 'Owner', 'Admin', 'ServiceProvider'], 
            required: true 
        }
    },
    // Notification Details
    type: {
        type: String,
        enum: [
            'booking_confirmed', 'booking_cancelled', 'booking_completed', 'booking_reminder',
            'new_booking',
            'payment_received', 'payment_failed', 'refund_processed',
            'vehicle_approved', 'vehicle_rejected',
            'driver_approved', 'driver_rejected',
            'damage_detected', 'damage_report_ready',
            'review_received', 'response_received',
            'pickup_reminder', 'return_reminder', 'overdue_rental',
            'account_verified', 'account_suspended',
            'new_message', 'system_alert'
        ],
        required: true,
        index: true
    },
    title: {
        type: String,
        required: true,
        maxlength: 100
    },
    message: {
        type: String,
        required: true,
        maxlength: 500
    },
    // Related entities (embedded for quick access)
    relatedEntity: {
        entityType: { type: String, enum: ['booking', 'vehicle', 'payment', 'damage_report', 'review', 'message', 'driver'] },
        entityId: { type: mongoose.Schema.Types.ObjectId }
    },
    // Delivery channels
    channels: {
        inApp: { 
            sent: { type: Boolean, default: false },
            sentAt: { type: Date }
        },
        email: { 
            sent: { type: Boolean, default: false },
            sentAt: { type: Date },
            emailAddress: { type: String }
        },
        sms: { 
            sent: { type: Boolean, default: false },
            sentAt: { type: Date },
            phoneNumber: { type: String }
        },
        push: { 
            sent: { type: Boolean, default: false },
            sentAt: { type: Date },
            deviceToken: { type: String }
        }
    },
    // Status
    isRead: {
        type: Boolean,
        default: false,
        index: true
    },
    readAt: {
        type: Date
    },
    // Priority
    priority: {
        type: String,
        enum: ['low', 'normal', 'high', 'urgent'],
        default: 'normal',
        index: true
    },
    // Action button (optional)
    action: {
        label: { type: String },
        url: { type: String },
        type: { type: String, enum: ['navigate', 'external', 'api'] }
    },
    // Expiry
    expiresAt: {
        type: Date
    }
}, {
    timestamps: true
});

// Compound indexes for optimized queries
notificationSchema.index({ 'recipient.id': 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ 'recipient.id': 1, type: 1 });
notificationSchema.index({ 'recipient.id': 1, priority: 1, isRead: 1 });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index for auto-deletion

// Static method to create and send notification
notificationSchema.statics.createNotification = async function(data) {
    const notification = await this.create(data);
    // Here you would integrate with actual notification services
    // e.g., SendGrid for email, Twilio for SMS, Firebase for push
    return notification;
};

// Method to mark as read
notificationSchema.methods.markAsRead = async function() {
    this.isRead = true;
    this.readAt = new Date();
    await this.save();
};

notificationSchema.set('toJSON', { virtuals: true });
notificationSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Notification', notificationSchema);
