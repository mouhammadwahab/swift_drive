const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { User, ServiceProvider, Conversation, Message, Admin } = require('../models');

/** Simple per-user window for abusive `send_message` bursts */
const socketChatBurst = new Map();

function consumeSocketChatBudget(userMongoIdStr, limit = 90, windowMs = 60000) {
    const key = String(userMongoIdStr || '');
    if (!key) return false;
    const now = Date.now();
    let stamps = socketChatBurst.get(key) || [];
    stamps = stamps.filter((ts) => now - ts < windowMs);
    if (stamps.length >= limit) {
        socketChatBurst.set(key, stamps);
        return false;
    }
    stamps.push(now);
    socketChatBurst.set(key, stamps);
    return true;
}

/**
 * SOCKET.IO CONFIGURATION
 * 
 * Real-time chat system between Users and Service Providers
 * Features:
 * - Direct messaging
 * - Typing indicators
 * - Read receipts
 * - Online status
 * - Message delivery confirmation
 */

let io;

/**
 * Initialize Socket.IO server
 * @param {Object} server - HTTP server instance
 * @returns {Object} Socket.IO instance
 */
const initializeSocket = (server) => {
    io = new Server(server, {
        cors: {
            origin: process.env.CLIENT_URL || '*',
            methods: ['GET', 'POST'],
            credentials: true
        },
        pingTimeout: 60000,
        pingInterval: 25000
    });

    // Authentication middleware
    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];

            if (!token) {
                return next(new Error('Authentication required'));
            }

            // Verify JWT
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const role = decoded.role;

            if (role === 'admin') {
                const admin = await Admin.findById(decoded.id).select('-password');
                if (!admin) {
                    return next(new Error('Admin profile missing for this token.'));
                }
                socket.userId = admin._id.toString();
                socket.userRole = 'admin';
                socket.userModel = 'Admin';
                socket.user = admin;
                return next();
            }

            if (role !== 'customer' && role !== 'service_provider') {
                return next(
                    new Error(
                        `Chat socket: unsupported role "${role || 'none'}". Use a customer, service provider, or admin token.`
                    )
                );
            }

            // Get user from database
            let user;
            if (role === 'customer') {
                user = await User.findById(decoded.id).select('-password');
                if (!user) {
                    return next(
                        new Error(
                            'Customer profile missing for this token. Sign out and complete registration again, or your account was removed from the server.'
                        )
                    );
                }
            } else {
                user = await ServiceProvider.findById(decoded.id).select('-password');
                if (!user) {
                    return next(
                        new Error(
                            'Service provider profile missing for this token. Sign in again or contact support if your account was removed.'
                        )
                    );
                }
            }

            socket.userId = user._id.toString();
            socket.userRole = decoded.role;
            socket.userModel = decoded.role === 'customer' ? 'User' : 'ServiceProvider';
            socket.user = user;

            next();
        } catch (error) {
            console.error('Socket authentication error:', error);
            return next(new Error('Invalid token'));
        }
    });

    // Connection handler
    io.on('connection', (socket) => {
        console.log(`✅ User connected: ${socket.userId} (${socket.userRole})`);

        // Join user's personal room
        socket.join(socket.userId);

        if (socket.userRole === 'admin') {
            socket.join('admin:analytics');
        }

        // Emit online status to user's conversations
        emitOnlineStatus(socket.userId, true);

        // ==================== EVENT HANDLERS ====================

        /**
         * Join a conversation room
         * @event join_conversation
         * @param {string} conversationId - Conversation ID
         */
        socket.on('join_conversation', async (conversationId) => {
            try {
                const cid =
                    typeof conversationId === 'string'
                        ? conversationId.trim()
                        : String(conversationId ?? '').trim();
                if (!cid) {
                    return socket.emit('error', { message: 'Conversation id required' });
                }
                const conversation = await Conversation.findById(cid);

                if (!conversation) {
                    return socket.emit('error', { message: 'Conversation not found' });
                }

                const isParticipant = conversation.participants.some(
                    (p) =>
                        p.isActive &&
                        String(p.user) === String(socket.userId)
                );

                if (!isParticipant) {
                    return socket.emit('error', { message: 'Not authorized to join this conversation' });
                }

                socket.join(cid);
                console.log(`User ${socket.userId} joined conversation ${cid}`);

                await markMessagesAsDelivered(cid, socket.userId);

                socket.emit('joined_conversation', { conversationId: cid });
            } catch (error) {
                console.error('Join conversation error:', error);
                socket.emit('error', { message: 'Failed to join conversation' });
            }
        });

        /**
         * Leave a conversation room
         * @event leave_conversation
         * @param {string} conversationId - Conversation ID
         */
        socket.on('leave_conversation', (conversationId) => {
            socket.leave(conversationId);
            console.log(`User ${socket.userId} left conversation ${conversationId}`);
        });

        /**
         * Send a message
         * @event send_message
         * @param {Object} data - Message data
         */
        socket.on('send_message', async (data) => {
            try {
                const { conversationId, content, type = 'text', replyTo, attachment } = data;

                // Validate conversation
                const conversation = await Conversation.findById(conversationId);
                if (!conversation) {
                    return socket.emit('error', { message: 'Conversation not found' });
                }

                // Check authorization
                const isParticipant = conversation.participants.some(
                    (p) =>
                        p.isActive &&
                        String(p.user) === String(socket.userId)
                );
                if (!isParticipant) {
                    return socket.emit('error', { message: 'Not authorized' });
                }

                if (!consumeSocketChatBudget(socket.userId)) {
                    return socket.emit('error', {
                        message: 'Sending messages too quickly. Slow down briefly and try again.'
                    });
                }

                // Create message
                const messageData = {
                    conversation: conversationId,
                    sender: {
                        user: socket.userId,
                        userModel: socket.userModel
                    },
                    type: type,
                    status: 'sent'
                };

                if (type === 'text') {
                    messageData.content = { text: typeof content === 'string' ? content : '' };
                } else if (type === 'image' || type === 'file') {
                    const media =
                        attachment && typeof attachment === 'object'
                            ? attachment
                            : content && typeof content === 'object'
                              ? content
                              : {};
                    messageData.content = {
                        mediaUrl: media.url || media.mediaUrl,
                        mediaType: media.type || media.mediaType,
                        fileName: media.fileName,
                        mediaSize: media.size || media.mediaSize,
                        thumbnailUrl: media.thumbnail || media.thumbnailUrl
                    };
                }

                if (replyTo) {
                    const replyMessage = await Message.findById(replyTo);
                    if (replyMessage) {
                        messageData.replyTo = {
                            message: replyTo,
                            snippet: replyMessage.content.text?.substring(0, 100)
                        };
                    }
                }

                const message = await Message.create(messageData);

                // Populate sender details
                await message.populate({
                    path: 'sender.user',
                    select: 'firstName lastName profilePicture companyName'
                });

                const { emitChatMessageCreated } = require('../services/chatRealtime');
                await emitChatMessageCreated({
                    message,
                    conversation,
                    senderId: socket.userId,
                    senderDisplayName:
                        socket.user.firstName ||
                        socket.user.companyName ||
                        'Someone',
                    tempId: data.tempId,
                });

            } catch (error) {
                console.error('Send message error:', error);
                socket.emit('error', { message: 'Failed to send message', error: error.message });
            }
        });

        /**
         * Typing indicator
         * @event typing
         * @param {string} conversationId - Conversation ID
         */
        socket.on('typing', async (conversationId) => {
            socket.to(conversationId).emit('user_typing', {
                userId: socket.userId,
                userName: socket.user.firstName || socket.user.companyName,
                conversationId: conversationId
            });
        });

        /**
         * Stop typing indicator
         * @event stop_typing
         * @param {string} conversationId - Conversation ID
         */
        socket.on('stop_typing', async (conversationId) => {
            socket.to(conversationId).emit('user_stop_typing', {
                userId: socket.userId,
                conversationId: conversationId
            });
        });

        /**
         * Mark messages as read
         * @event mark_as_read
         * @param {Object} data - { conversationId, messageIds }
         */
        socket.on('mark_as_read', async (data) => {
            try {
                const { conversationId, messageIds } = data;

                // Mark messages as read
                await Message.updateMany(
                    {
                        _id: { $in: messageIds },
                        conversation: conversationId,
                        'sender.user': { $ne: socket.userId }
                    },
                    {
                        $addToSet: {
                            readBy: {
                                user: socket.userId,
                                readAt: new Date()
                            }
                        },
                        $set: { status: 'read' }
                    }
                );

                // Reset unread count
                const conversation = await Conversation.findById(conversationId);
                if (conversation) {
                    await conversation.resetUnread(socket.userId);
                }

                // Notify sender about read receipt
                socket.to(conversationId).emit('messages_read', {
                    conversationId: conversationId,
                    messageIds: messageIds,
                    readBy: socket.userId,
                    readAt: new Date()
                });

            } catch (error) {
                console.error('Mark as read error:', error);
            }
        });

        /**
         * Delete message
         * @event delete_message
         * @param {Object} data - { messageId, deleteForEveryone }
         */
        socket.on('delete_message', async (data) => {
            try {
                const { messageId, deleteForEveryone = false } = data;

                const message = await Message.findById(messageId);
                if (!message) {
                    return socket.emit('error', { message: 'Message not found' });
                }

                // Check authorization
                if (String(message.sender.user) !== String(socket.userId)) {
                    return socket.emit('error', { message: 'Not authorized to delete this message' });
                }

                if (deleteForEveryone) {
                    // Hard delete (only if within 1 hour)
                    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
                    if (message.createdAt > hourAgo) {
                        message.flags.isDeleted = true;
                        message.flags.deletedAt = new Date();
                        message.content.text = 'This message was deleted';
                        await message.save();

                        io.to(message.conversation.toString()).emit('message_deleted', {
                            messageId: messageId,
                            conversationId: message.conversation
                        });
                    } else {
                        return socket.emit('error', { message: 'Cannot delete message older than 1 hour' });
                    }
                } else {
                    // Soft delete for this user only
                    await message.softDelete(socket.userId);
                    socket.emit('message_deleted_for_me', { messageId: messageId });
                }

            } catch (error) {
                console.error('Delete message error:', error);
                socket.emit('error', { message: 'Failed to delete message' });
            }
        });

        /**
         * Edit message
         * @event edit_message
         * @param {Object} data - { messageId, newContent }
         */
        socket.on('edit_message', async (data) => {
            try {
                const { messageId, newContent } = data;

                const message = await Message.findById(messageId);
                if (!message) {
                    return socket.emit('error', { message: 'Message not found' });
                }

                // Check authorization
                if (String(message.sender.user) !== String(socket.userId)) {
                    return socket.emit('error', { message: 'Not authorized' });
                }

                await message.editMessage(newContent);

                io.to(message.conversation.toString()).emit('message_edited', {
                    messageId: messageId,
                    newContent: newContent,
                    editedAt: message.flags.editedAt,
                    conversationId: message.conversation
                });

            } catch (error) {
                console.error('Edit message error:', error);
                socket.emit('error', { message: 'Failed to edit message' });
            }
        });

        // Disconnection handler
        socket.on('disconnect', () => {
            console.log(`❌ User disconnected: ${socket.userId}`);
            emitOnlineStatus(socket.userId, false);
        });
    });

    return io;
};

// ==================== HELPER FUNCTIONS ====================

/**
 * Mark messages as delivered for a user
 */
const markMessagesAsDelivered = async (conversationId, userId) => {
    try {
        const messages = await Message.find({
            conversation: conversationId,
            'sender.user': { $ne: userId },
            status: 'sent'
        });

        for (const message of messages) {
            await message.markAsDelivered(userId);
        }
    } catch (error) {
        console.error('Mark as delivered error:', error);
    }
};

/**
 * Emit online status to user's conversations
 */
const emitOnlineStatus = async (userId, isOnline) => {
    try {
        const conversations = await Conversation.find({
            'participants.user': userId,
            'participants.isActive': true,
            status: 'active'
        });

        for (const conversation of conversations) {
            io.to(conversation._id.toString()).emit('user_status', {
                userId: userId,
                isOnline: isOnline,
                timestamp: new Date()
            });
        }
    } catch (error) {
        console.error('Emit online status error:', error);
    }
};

/**
 * Get Socket.IO instance
 */
const getIO = () => {
    if (!io) {
        throw new Error('Socket.IO not initialized');
    }
    return io;
};

/**
 * Send notification to specific user
 */
const sendNotificationToUser = (userId, event, data) => {
    if (io) {
        io.to(userId.toString()).emit(event, data);
    }
};

module.exports = {
    initializeSocket,
    getIO,
    sendNotificationToUser
};
