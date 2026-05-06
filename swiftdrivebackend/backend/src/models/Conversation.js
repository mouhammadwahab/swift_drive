const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema({
    // Participants
    participants: [{
        user: { 
            type: mongoose.Schema.Types.ObjectId, 
            required: true,
            refPath: 'participants.userModel'
        },
        userModel: { 
            type: String, 
            required: true,
            enum: ['User', 'Owner', 'ServiceProvider', 'Admin']
        },
        joinedAt: { type: Date, default: Date.now },
        leftAt: { type: Date },
        isActive: { type: Boolean, default: true }
    }],
    // Conversation Type
    type: {
        type: String,
        enum: ['direct', 'support', 'booking_related'],
        default: 'direct',
        required: true
    },
    // Related Booking (if conversation is booking-related)
    relatedBooking: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Booking'
    },
    // Related Vehicle
    relatedVehicle: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Vehicle'
    },
    // Last Message Info (embedded for quick access)
    lastMessage: {
        content: { type: String },
        sender: { type: mongoose.Schema.Types.ObjectId, refPath: 'lastMessage.senderModel' },
        senderModel: { type: String, enum: ['User', 'Owner', 'ServiceProvider', 'Admin'] },
        timestamp: { type: Date },
        type: { type: String, enum: ['text', 'image', 'file', 'system'] }
    },
    // Unread counts for each participant
    unreadCounts: [{
        user: { type: mongoose.Schema.Types.ObjectId },
        count: { type: Number, default: 0 }
    }],
    // Conversation Status
    status: {
        type: String,
        enum: ['active', 'archived', 'closed', 'blocked'],
        default: 'active',
        index: true
    },
    // Metadata
    metadata: {
        title: { type: String }, // Custom conversation title
        isSupport: { type: Boolean, default: false },
        priority: { type: String, enum: ['low', 'normal', 'high', 'urgent'], default: 'normal' },
        tags: [{ type: String }]
    },
    // Archiving
    archivedBy: [{
        user: { type: mongoose.Schema.Types.ObjectId },
        archivedAt: { type: Date }
    }],
    // Blocking
    blockedBy: {
        user: { type: mongoose.Schema.Types.ObjectId },
        blockedAt: { type: Date },
        reason: { type: String }
    }
}, {
    timestamps: true
});

// Indexes for optimized queries
conversationSchema.index({ 'participants.user': 1, status: 1 });
conversationSchema.index({ 'participants.user': 1, 'lastMessage.timestamp': -1 });
conversationSchema.index({ relatedBooking: 1 });
conversationSchema.index({ type: 1, status: 1 });
conversationSchema.index({ 'metadata.isSupport': 1, 'metadata.priority': 1 });

// Method to add participant
conversationSchema.methods.addParticipant = async function(userId, userModel) {
    if (!this.participants.some(p => p.user.toString() === userId.toString())) {
        this.participants.push({ user: userId, userModel: userModel });
        this.unreadCounts.push({ user: userId, count: 0 });
        await this.save();
    }
};

// Method to remove participant
conversationSchema.methods.removeParticipant = async function(userId) {
    const participant = this.participants.find(p => p.user.toString() === userId.toString());
    if (participant) {
        participant.isActive = false;
        participant.leftAt = new Date();
        await this.save();
    }
};

// Method to increment unread count
conversationSchema.methods.incrementUnread = async function(userId) {
    const idStr = userId && userId.toString ? userId.toString() : String(userId);
    const unreadCount = this.unreadCounts.find(
        (u) => u.user && u.user.toString() === idStr
    );
    if (unreadCount) {
        unreadCount.count += 1;
    } else {
        this.unreadCounts.push({ user: userId, count: 1 });
    }
    await this.save();
};

// Method to reset unread count
conversationSchema.methods.resetUnread = async function(userId) {
    const idStr = userId && userId.toString ? userId.toString() : String(userId);
    const unreadCount = this.unreadCounts.find(
        (u) => u.user && u.user.toString() === idStr
    );
    if (unreadCount) {
        unreadCount.count = 0;
        await this.save();
    }
};

conversationSchema.set('toJSON', { virtuals: true });
conversationSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Conversation', conversationSchema);
