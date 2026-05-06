const mongoose = require('mongoose');
const { Conversation, Message, User, ServiceProvider } = require('../models');
const { emitChatMessageCreated } = require('../services/chatRealtime');

/** Stable Mongo user id string for queries (avoids ObjectId / `.id` edge cases). */
function viewerMongoId(req) {
    const id = req.user._id ?? req.user.id;
    return id == null ? '' : String(id);
}

/**
 * CHAT CONTROLLER
 * 
 * REST API endpoints for chat functionality
 * WebSocket handles real-time messaging, REST API handles:
 * - Conversation management
 * - Message history retrieval
 * - Search and filters
 */

// ==================== CONVERSATION MANAGEMENT ====================

/**
 * @desc    Get or create conversation between user and service provider
 * @route   POST /api/chat/conversations
 * @access  Protected
 */
exports.getOrCreateConversation = async (req, res) => {
    try {
        const { participantId, participantModel, type = 'direct', relatedBooking, relatedVehicle } = req.body;

        if (!participantId || !participantModel) {
            return res.status(400).json({
                success: false,
                message: 'Participant ID and model are required'
            });
        }

        // Validate participant model
        if (!['User', 'ServiceProvider'].includes(participantModel)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid participant model'
            });
        }

        const viewerIdStr = viewerMongoId(req);
        const otherIdStr = String(participantId).trim();

        /** Avoid duplicate threads: same pair, same contextual links (`relatedBooking` / `relatedVehicle`). */
        const bookingKey = relatedBooking ? String(relatedBooking) : '';
        const vehicleKey = relatedVehicle ? String(relatedVehicle) : '';

        const pairFilter = {
            type: type,
            status: 'active',
            participants: {
                $all: [
                    { $elemMatch: { user: viewerIdStr, isActive: true } },
                    { $elemMatch: { user: otherIdStr, isActive: true } },
                ]
            },
        };

        const candidates = await Conversation.find(pairFilter);

        let conversation =
            candidates.find((c) => {
                const active = (c.participants || []).filter((p) => p.isActive);
                if (active.length !== 2) return false;
                const ids = new Set(active.map((p) => String(p.user)));
                if (!(ids.has(viewerIdStr) && ids.has(otherIdStr))) return false;
                const b = c.relatedBooking ? String(c.relatedBooking) : '';
                const v = c.relatedVehicle ? String(c.relatedVehicle) : '';
                return b === bookingKey && v === vehicleKey;
            }) || null;

        if (conversation) {
            await conversation.populate([
                {
                    path: 'participants.user',
                    select:
                        'firstName lastName companyName ownerName profilePicture email phone profile firebaseUid'
                },
                { path: 'relatedBooking', select: 'bookingNumber status' },
                { path: 'relatedVehicle', select: 'make model year images' }
            ]);

            return res.status(200).json({
                success: true,
                message: 'Conversation retrieved',
                data: { conversation }
            });
        }

        // Create new conversation
        const currentUserModel = req.user.role === 'customer' ? 'User' : 'ServiceProvider';

        const me = viewerMongoId(req);
        conversation = await Conversation.create({
            participants: [
                {
                    user: me,
                    userModel: currentUserModel,
                    isActive: true
                },
                {
                    user: participantId,
                    userModel: participantModel,
                    isActive: true
                }
            ],
            type: type,
            relatedBooking: relatedBooking || null,
            relatedVehicle: relatedVehicle || null,
            status: 'active',
            unreadCounts: [
                { user: me, count: 0 },
                { user: participantId, count: 0 }
            ]
        });

        await conversation.populate([
            {
                path: 'participants.user',
                select: 'firstName lastName companyName ownerName profilePicture email phone profile firebaseUid'
            },
            { path: 'relatedBooking', select: 'bookingNumber status' },
            { path: 'relatedVehicle', select: 'make model year images' }
        ]);

        res.status(201).json({
            success: true,
            message: 'Conversation created successfully',
            data: { conversation }
        });

    } catch (error) {
        console.error('Get/Create Conversation Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating conversation',
            error: error.message
        });
    }
};

/**
 * @desc    Get all user conversations
 * @route   GET /api/chat/conversations
 * @access  Protected
 */
exports.getConversations = async (req, res) => {
    try {
        const { status = 'active', page = 1, limit = 20 } = req.query;
        const skip = (page - 1) * limit;
        const me = viewerMongoId(req);

        const conversations = await Conversation.find({
            'participants.user': me,
            'participants.isActive': true,
            status: status
        })
            .populate({
                path: 'participants.user',
                select: 'firstName lastName companyName ownerName profilePicture email phone profile firebaseUid'
            })
            .populate('relatedBooking', 'bookingNumber status startDate endDate')
            .populate('relatedVehicle', 'make model year images')
            .populate({
                path: 'lastMessage.sender',
                select: 'firstName lastName companyName firebaseUid email'
            })
            .sort({ 'lastMessage.timestamp': -1 })
            .skip(skip)
            .limit(parseInt(limit));

        const viewerId = me;

        // Get unread count for current user
        const conversationsWithUnread = conversations.map(conv => {
            const convObj = conv.toObject();
            const unreadCount = conv.unreadCounts.find(
                (u) => u.user && String(u.user) === viewerId
            );
            convObj.unreadCount = unreadCount ? unreadCount.count : 0;
            return convObj;
        });

        const total = await Conversation.countDocuments({
            'participants.user': me,
            'participants.isActive': true,
            status: status
        });

        res.status(200).json({
            success: true,
            count: conversations.length,
            total,
            page: parseInt(page),
            pages: Math.ceil(total / limit),
            data: { conversations: conversationsWithUnread }
        });

    } catch (error) {
        console.error('Get Conversations Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching conversations',
            error: error.message
        });
    }
};

/**
 * @desc    Get single conversation details
 * @route   GET /api/chat/conversations/:id
 * @access  Protected
 */
exports.getConversationById = async (req, res) => {
    try {
        const conversation = await Conversation.findOne({
            _id: req.params.id,
            'participants.user': viewerMongoId(req)
        })
            .populate({
                path: 'participants.user',
                select: 'firstName lastName companyName ownerName profilePicture email phone businessAddress profile firebaseUid'
            })
            .populate('relatedBooking')
            .populate('relatedVehicle');

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: 'Conversation not found'
            });
        }

        const viewerId = viewerMongoId(req);
        const unreadCount = conversation.unreadCounts.find(
            (u) => u.user && String(u.user) === viewerId
        );

        const convObj = conversation.toObject();
        convObj.unreadCount = unreadCount ? unreadCount.count : 0;

        res.status(200).json({
            success: true,
            data: { conversation: convObj }
        });

    } catch (error) {
        console.error('Get Conversation Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching conversation',
            error: error.message
        });
    }
};

/**
 * @desc    Archive conversation
 * @route   PUT /api/chat/conversations/:id/archive
 * @access  Protected
 */
exports.archiveConversation = async (req, res) => {
    try {
        const me = viewerMongoId(req);
        const conversation = await Conversation.findOneAndUpdate(
            {
                _id: req.params.id,
                'participants.user': me
            },
            {
                status: 'archived',
                $push: {
                    archivedBy: {
                        user: me,
                        archivedAt: new Date()
                    }
                }
            },
            { new: true }
        );

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: 'Conversation not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Conversation archived successfully',
            data: { conversation }
        });

    } catch (error) {
        console.error('Archive Conversation Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error archiving conversation',
            error: error.message
        });
    }
};

/**
 * @desc    Delete conversation (leave)
 * @route   DELETE /api/chat/conversations/:id
 * @access  Protected
 */
exports.deleteConversation = async (req, res) => {
    try {
        const conversation = await Conversation.findById(req.params.id);

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: 'Conversation not found'
            });
        }

        // Mark participant as inactive
        await conversation.removeParticipant(viewerMongoId(req));

        res.status(200).json({
            success: true,
            message: 'Conversation deleted successfully'
        });

    } catch (error) {
        console.error('Delete Conversation Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error deleting conversation',
            error: error.message
        });
    }
};

// ==================== MESSAGE MANAGEMENT ====================

/**
 * @desc    Send a text message (REST)
 * @route   POST /api/chat/conversations/:id/messages
 * @access  Protected
 */
exports.sendConversationMessage = async (req, res) => {
    try {
        const { content } = req.body;
        if (!content || typeof content !== 'string' || !content.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Message content is required'
            });
        }

        const me = viewerMongoId(req);
        const conversation = await Conversation.findOne({
            _id: req.params.id,
            'participants.user': me,
            'participants.isActive': true,
            status: 'active'
        });

        if (!conversation) {
            console.warn('[chat] sendConversationMessage 404', {
                conversationId: req.params.id,
                viewerId: me
            });
            return res.status(404).json({
                success: false,
                message: 'Conversation not found'
            });
        }

        let userModel = 'User';
        if (req.userRole === 'service_provider') userModel = 'ServiceProvider';
        else if (req.userRole === 'admin') userModel = 'Admin';

        const text = content.trim();
        const message = await Message.create({
            conversation: conversation._id,
            sender: {
                user: me,
                userModel
            },
            type: 'text',
            content: { text }
        });

        await message.populate({
            path: 'sender.user',
            select: 'firstName lastName companyName profilePicture email firebaseUid'
        });

        conversation.lastMessage = {
            content: text.substring(0, 500),
            sender: me,
            senderModel: userModel,
            timestamp: new Date(),
            type: 'text'
        };
        await conversation.save();

        const senderDisplayName =
            (req.user?.firstName &&
                `${req.user.firstName} ${req.user.lastName || ''}`.trim()) ||
            req.user?.companyName ||
            'Someone';

        await emitChatMessageCreated({
            message,
            conversation,
            senderId: me,
            senderDisplayName,
            tempId: null,
        });

        return res.status(201).json({
            success: true,
            message: 'Message sent',
            data: { message }
        });
    } catch (error) {
        console.error('Send message (REST) error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to send message',
            error: error.message
        });
    }
};

/**
 * @desc    Get messages in a conversation
 * @route   GET /api/chat/conversations/:id/messages
 * @access  Protected
 */
exports.getMessages = async (req, res) => {
    try {
        const rawLimit = parseInt(req.query.limit, 10);
        const limitNum = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 120) : 50;
        const rawPage = parseInt(req.query.page, 10);
        const page = Number.isFinite(rawPage) ? Math.max(rawPage, 1) : 1;

        const cursorIdRaw =
            typeof req.query.cursor === 'string' ? req.query.cursor.trim() : '';
        const useCursor =
            cursorIdRaw.length > 0 && mongoose.Types.ObjectId.isValid(cursorIdRaw);

        const skip = useCursor ? 0 : (page - 1) * limitNum;
        const me = viewerMongoId(req);

        // Verify user is participant
        const conversation = await Conversation.findOne({
            _id: req.params.id,
            'participants.user': me,
            'participants.isActive': true
        });

        if (!conversation) {
            console.warn('[chat] getMessages 404', {
                conversationId: req.params.id,
                viewerId: me
            });
            return res.status(404).json({
                success: false,
                message: 'Conversation not found or access denied'
            });
        }

        await conversation.resetUnread(me);

        const baseFilter = {
            conversation: req.params.id,
            'flags.deletedFor': { $ne: me }
        };

        /** `cursor` walks **older** than the anchor message (for infinite-scroll history above the fold). */
        let olderThanAnchorFilter = {};
        if (useCursor) {
            const anchor = await Message.findOne({
                _id: cursorIdRaw,
                conversation: req.params.id
            }).select('createdAt _id');

            if (!anchor) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid cursor'
                });
            }

            olderThanAnchorFilter = {
                $or: [
                    { createdAt: { $lt: anchor.createdAt } },
                    { createdAt: anchor.createdAt, _id: { $lt: anchor._id } }
                ]
            };
        }

        const filter = useCursor ? { $and: [baseFilter, olderThanAnchorFilter] } : baseFilter;

        const messagesDescending = await Message.find(filter)
            .populate({
                path: 'sender.user',
                select: 'firstName lastName companyName profilePicture firebaseUid email'
            })
            .populate({
                path: 'replyTo.message',
                select: 'content sender',
                populate: {
                    path: 'sender.user',
                    select: 'firstName lastName companyName firebaseUid email'
                }
            })
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(limitNum);

        const chronological = [...messagesDescending].reverse();

        const total = await Message.countDocuments({
            conversation: req.params.id,
            'flags.deletedFor': { $ne: me }
        });

        const resp = {
            success: true,
            count: chronological.length,
            total,
            data: { messages: chronological }
        };

        if (!useCursor) {
            resp.page = parseInt(page, 10);
            resp.pages = Math.ceil(total / limitNum);
        }

        if (useCursor && chronological.length === limitNum && chronological[0]?._id) {
            resp.cursor = {
                nextOlder: String(chronological[0]._id)
            };
        }

        res.status(200).json(resp);

    } catch (error) {
        console.error('Get Messages Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching messages',
            error: error.message
        });
    }
};

/**
 * @desc    Search messages
 * @route   GET /api/chat/conversations/:id/messages/search
 * @access  Protected
 */
exports.searchMessages = async (req, res) => {
    try {
        const { query, type } = req.query;

        if (!query) {
            return res.status(400).json({
                success: false,
                message: 'Search query is required'
            });
        }

        const me = viewerMongoId(req);
        // Verify user is participant
        const conversation = await Conversation.findOne({
            _id: req.params.id,
            'participants.user': me
        });

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: 'Conversation not found'
            });
        }

        const filter = {
            conversation: req.params.id,
            'content.text': { $regex: query, $options: 'i' },
            'flags.deletedFor': { $ne: me }
        };

        if (type) {
            filter.type = type;
        }

        const messages = await Message.find(filter)
            .populate({
                path: 'sender.user',
                select: 'firstName lastName companyName profilePicture firebaseUid email'
            })
            .sort({ createdAt: -1 })
            .limit(50);

        res.status(200).json({
            success: true,
            count: messages.length,
            data: { messages }
        });

    } catch (error) {
        console.error('Search Messages Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error searching messages',
            error: error.message
        });
    }
};

/**
 * @desc    Get unread messages count
 * @route   GET /api/chat/unread-count
 * @access  Protected
 */
exports.getUnreadCount = async (req, res) => {
    try {
        const me = viewerMongoId(req);
        const conversations = await Conversation.find({
            'participants.user': me,
            'participants.isActive': true,
            status: 'active'
        });

        let totalUnread = 0;
        const unreadByConversation = [];
        const viewerId = me;

        for (const conversation of conversations) {
            const unreadCount = conversation.unreadCounts.find(
                (u) => u.user && String(u.user) === viewerId
            );
            const count = unreadCount ? unreadCount.count : 0;
            totalUnread += count;

            if (count > 0) {
                unreadByConversation.push({
                    conversationId: conversation._id,
                    count: count
                });
            }
        }

        res.status(200).json({
            success: true,
            data: {
                totalUnread,
                unreadByConversation
            }
        });

    } catch (error) {
        console.error('Get Unread Count Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching unread count',
            error: error.message
        });
    }
};

/**
 * @desc    Mark conversation as read
 * @route   PUT /api/chat/conversations/:id/mark-read
 * @access  Protected
 */
exports.markConversationAsRead = async (req, res) => {
    try {
        const me = viewerMongoId(req);
        const conversation = await Conversation.findOne({
            _id: req.params.id,
            'participants.user': me
        });

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: 'Conversation not found'
            });
        }

        const viewerId = me;

        // Reset unread count
        await conversation.resetUnread(viewerId);

        // Mark all unread messages as read
        await Message.updateMany(
            {
                conversation: req.params.id,
                'sender.user': { $ne: viewerId },
                'readBy.user': { $ne: viewerId }
            },
            {
                $addToSet: {
                    readBy: {
                        user: viewerId,
                        readAt: new Date()
                    }
                },
                $set: { status: 'read' }
            }
        );

        res.status(200).json({
            success: true,
            message: 'Conversation marked as read'
        });

    } catch (error) {
        console.error('Mark As Read Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error marking conversation as read',
            error: error.message
        });
    }
};

/**
 * @desc    Upload media for chat (to be used before sending message)
 * @route   POST /api/chat/upload
 * @access  Protected
 */
exports.uploadMedia = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'No file uploaded'
            });
        }

        // File is already uploaded to Cloudinary via multer middleware
        const fileUrl = req.file.path;
        const fileType = req.file.mimetype;
        const fileName = req.file.originalname;
        const fileSize = req.file.size;

        res.status(200).json({
            success: true,
            message: 'File uploaded successfully',
            data: {
                url: fileUrl,
                type: fileType,
                fileName: fileName,
                size: fileSize,
                thumbnail: req.file.thumbnail || fileUrl
            }
        });

    } catch (error) {
        console.error('Upload Media Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error uploading file',
            error: error.message
        });
    }
};
