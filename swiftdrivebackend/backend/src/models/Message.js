const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
    // Conversation reference
    conversation: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Conversation',
        required: [true, 'Conversation reference is required'],
        index: true
    },
    // Sender information
    sender: {
        user: { 
            type: mongoose.Schema.Types.ObjectId, 
            required: true,
            refPath: 'sender.userModel',
            index: true
        },
        userModel: { 
            type: String, 
            required: true,
            enum: ['User', 'Owner', 'ServiceProvider', 'Admin']
        }
    },
    // Message Type
    type: {
        type: String,
        enum: ['text', 'image', 'file', 'audio', 'video', 'location', 'system', 'booking_update'],
        default: 'text',
        required: true
    },
    // Message Content
    content: {
        text: { type: String, maxlength: 5000 },
        // For media messages
        mediaUrl: { type: String },
        mediaType: { type: String }, // image/jpeg, application/pdf, etc.
        mediaSize: { type: Number }, // in bytes
        thumbnailUrl: { type: String },
        fileName: { type: String },
        // For location messages
        location: {
            latitude: { type: Number },
            longitude: { type: Number },
            address: { type: String }
        }
    },
    // System message details (for automated messages)
    systemMessage: {
        event: { 
            type: String, 
            enum: ['booking_created', 'booking_confirmed', 'booking_cancelled', 'payment_received', 
                   'damage_detected', 'user_joined', 'user_left', 'conversation_closed']
        },
        data: { type: mongoose.Schema.Types.Mixed }
    },
    // Reply to another message
    replyTo: {
        message: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
        snippet: { type: String, maxlength: 100 }
    },
    // Message Status
    status: {
        type: String,
        enum: ['sending', 'sent', 'delivered', 'read', 'failed'],
        default: 'sent',
        index: true
    },
    // Delivery and Read receipts
    deliveredTo: [{
        user: { type: mongoose.Schema.Types.ObjectId },
        deliveredAt: { type: Date }
    }],
    readBy: [{
        user: { type: mongoose.Schema.Types.ObjectId },
        readAt: { type: Date }
    }],
    // Reactions (emoji reactions)
    reactions: [{
        user: { type: mongoose.Schema.Types.ObjectId },
        emoji: { type: String },
        reactedAt: { type: Date, default: Date.now }
    }],
    // Message flags
    flags: {
        isEdited: { type: Boolean, default: false },
        editedAt: { type: Date },
        isDeleted: { type: Boolean, default: false },
        deletedAt: { type: Date },
        deletedFor: [{ type: mongoose.Schema.Types.ObjectId }], // User IDs who deleted this message
        isPinned: { type: Boolean, default: false },
        isImportant: { type: Boolean, default: false }
    },
    // Mentions
    mentions: [{
        user: { type: mongoose.Schema.Types.ObjectId },
        userModel: { type: String, enum: ['User', 'Owner', 'ServiceProvider', 'Admin'] }
    }],
    // Metadata
    metadata: {
        ipAddress: { type: String },
        deviceType: { type: String, enum: ['mobile', 'web', 'desktop'] },
        userAgent: { type: String }
    }
}, {
    timestamps: true
});

// Indexes for optimized queries
messageSchema.index({ conversation: 1, createdAt: -1 });
messageSchema.index({ 'sender.user': 1, createdAt: -1 });
messageSchema.index({ conversation: 1, status: 1 });
messageSchema.index({ conversation: 1, type: 1 });
messageSchema.index({ 'flags.isDeleted': 1, createdAt: -1 });

// Update conversation's lastMessage after saving
messageSchema.post('save', async function() {
    try {
        const Conversation = mongoose.model('Conversation');
        await Conversation.findByIdAndUpdate(this.conversation, {
            'lastMessage.content': this.content.text || 'Media',
            'lastMessage.sender': this.sender.user,
            'lastMessage.senderModel': this.sender.userModel,
            'lastMessage.timestamp': this.createdAt,
            'lastMessage.type': this.type
        });

        // Increment unread count for all participants except sender
        const conversation = await Conversation.findById(this.conversation);
        if (conversation) {
            for (const participant of conversation.participants) {
                if (participant.user.toString() !== this.sender.user.toString() && participant.isActive) {
                    await conversation.incrementUnread(participant.user);
                }
            }
        }
    } catch (error) {
        console.error('Error updating conversation:', error);
    }
});

// Method to mark as read
messageSchema.methods.markAsRead = async function(userId) {
    if (!this.readBy.some(r => r.user.toString() === userId.toString())) {
        this.readBy.push({ user: userId, readAt: new Date() });
        this.status = 'read';
        await this.save();
        
        // Reset unread count for this user in conversation
        const Conversation = mongoose.model('Conversation');
        const conversation = await Conversation.findById(this.conversation);
        if (conversation) {
            await conversation.resetUnread(userId);
        }
    }
};

// Method to mark as delivered
messageSchema.methods.markAsDelivered = async function(userId) {
    if (!this.deliveredTo.some(d => d.user.toString() === userId.toString())) {
        this.deliveredTo.push({ user: userId, deliveredAt: new Date() });
        if (this.status === 'sent') {
            this.status = 'delivered';
        }
        await this.save();
    }
};

// Method to soft delete message
messageSchema.methods.softDelete = async function(userId) {
    if (!this.flags.deletedFor.includes(userId)) {
        this.flags.deletedFor.push(userId);
        // If all participants have deleted, mark as fully deleted
        const Conversation = mongoose.model('Conversation');
        const conversation = await Conversation.findById(this.conversation);
        if (conversation && this.flags.deletedFor.length >= conversation.participants.length) {
            this.flags.isDeleted = true;
            this.flags.deletedAt = new Date();
        }
        await this.save();
    }
};

// Method to edit message
messageSchema.methods.editMessage = async function(newContent) {
    this.content.text = newContent;
    this.flags.isEdited = true;
    this.flags.editedAt = new Date();
    await this.save();
};

// Virtual to check if message is visible to user
messageSchema.methods.isVisibleTo = function(userId) {
    return !this.flags.deletedFor.includes(userId);
};

messageSchema.set('toJSON', { virtuals: true });
messageSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Message', messageSchema);
