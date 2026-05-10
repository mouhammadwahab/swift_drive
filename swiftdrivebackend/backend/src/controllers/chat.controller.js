const mongoose = require('mongoose');
const { Conversation, Message, User, ServiceProvider } = require('../models');
const { emitChatMessageCreated } = require('../services/chatRealtime');

/** Stable Mongo user id string for queries (avoids ObjectId / `.id` edge cases). */
function viewerMongoId(req) {
    const id = req.user._id ?? req.user.id;
    return id == null ? '' : String(id);
}

/** Fields needed for chat UI (portal + app). */
const USER_CHAT_FIELDS =
    'firstName lastName email phone companyName ownerName ownerFullName profilePicture firebaseUid profile';
const SP_CHAT_FIELDS =
    'firstName lastName email phone companyName ownerName ownerFullName profilePicture firebaseUid profile businessAddress';

function attachSyntheticFullName(doc) {
    if (!doc || typeof doc !== 'object') return;
    const fn = String(doc.firstName ?? '').trim();
    const ln = String(doc.lastName ?? '').trim();
    if ((fn || ln) && !String(doc.fullName ?? '').trim()) {
        doc.fullName = `${fn} ${ln}`.trim();
    }
}

async function loadUserAndProviderMapsByIds(idSet) {
    const idArr = [...idSet].filter((id) => mongoose.Types.ObjectId.isValid(String(id)));
    if (!idArr.length) {
        return { userById: new Map(), spById: new Map() };
    }
    const [users, sps] = await Promise.all([
        User.find({ _id: { $in: idArr } }).select(USER_CHAT_FIELDS).lean(),
        ServiceProvider.find({ _id: { $in: idArr } }).select(SP_CHAT_FIELDS).lean()
    ]);
    for (const u of users) attachSyntheticFullName(u);
    for (const s of sps) attachSyntheticFullName(s);
    const userById = new Map(users.map((u) => [String(u._id), u]));
    const spById = new Map(sps.map((s) => [String(s._id), s]));
    return { userById, spById };
}

/**
 * Resolve a participant or lastMessage sender when `refPath` populate used the wrong collection
 * (e.g. renter Mongo id stored with userModel ServiceProvider → null user in JSON).
 */
function resolvePeer(id, declaredModel, userById, spById) {
    if (id == null) return { doc: null, userModel: declaredModel };
    const s = String(id);
    if (!mongoose.Types.ObjectId.isValid(s)) return { doc: null, userModel: declaredModel };

    if (declaredModel === 'User') {
        if (userById.has(s)) return { doc: userById.get(s), userModel: 'User' };
        if (spById.has(s)) return { doc: spById.get(s), userModel: 'ServiceProvider' };
    } else if (declaredModel === 'ServiceProvider') {
        if (spById.has(s)) return { doc: spById.get(s), userModel: 'ServiceProvider' };
        if (userById.has(s)) return { doc: userById.get(s), userModel: 'User' };
    } else if (declaredModel === 'Admin') {
        return { doc: null, userModel: declaredModel };
    }

    if (userById.has(s)) return { doc: userById.get(s), userModel: 'User' };
    if (spById.has(s)) return { doc: spById.get(s), userModel: 'ServiceProvider' };
    return { doc: null, userModel: declaredModel };
}

async function hydrateConversationsList(conversations) {
    if (!conversations?.length) return;
    const ids = new Set();
    for (const c of conversations) {
        for (const p of c.participants || []) {
            if (p.user != null) ids.add(String(p.user));
        }
        const lm = c.lastMessage;
        if (lm?.sender != null) ids.add(String(lm.sender));
    }
    const { userById, spById } = await loadUserAndProviderMapsByIds(ids);

    for (const c of conversations) {
        c.participants = (c.participants || []).map((p) => {
            if (p.user == null) return p;
            const { doc, userModel } = resolvePeer(p.user, p.userModel, userById, spById);
            return { ...p, user: doc, userModel: doc ? userModel : p.userModel };
        });
        if (c.lastMessage?.sender != null) {
            const lm = c.lastMessage;
            const { doc, userModel } = resolvePeer(lm.sender, lm.senderModel, userById, spById);
            c.lastMessage = {
                ...lm,
                sender: doc,
                senderModel: doc ? userModel : lm.senderModel
            };
        }
    }
}

async function hydrateMessageDocuments(messages) {
    if (!messages?.length) return;
    const ids = new Set();
    for (const m of messages) {
        const su = m.sender?.user;
        if (su != null) ids.add(String(su));
        const rep = m.replyTo?.message;
        if (rep && typeof rep === 'object' && rep.sender?.user != null) {
            ids.add(String(rep.sender.user));
        }
    }
    const { userById, spById } = await loadUserAndProviderMapsByIds(ids);

    for (const m of messages) {
        if (m.sender?.user != null) {
            const { doc, userModel } = resolvePeer(m.sender.user, m.sender.userModel, userById, spById);
            m.sender = { ...m.sender, user: doc, userModel: doc ? userModel : m.sender.userModel };
        }
        const rep = m.replyTo?.message;
        if (rep && typeof rep === 'object' && rep.sender?.user != null) {
            const { doc, userModel } = resolvePeer(rep.sender.user, rep.sender.userModel, userById, spById);
            rep.sender = { ...rep.sender, user: doc, userModel: doc ? userModel : rep.sender.userModel };
        }
    }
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
            const lean = await Conversation.findById(conversation._id)
                .populate('relatedBooking', 'bookingNumber status')
                .populate('relatedVehicle', 'make model year images')
                .lean();
            await hydrateConversationsList([lean]);

            return res.status(200).json({
                success: true,
                message: 'Conversation retrieved',
                data: { conversation: lean }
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

        const leanNew = await Conversation.findById(conversation._id)
            .populate('relatedBooking', 'bookingNumber status')
            .populate('relatedVehicle', 'make model year images')
            .lean();
        await hydrateConversationsList([leanNew]);

        res.status(201).json({
            success: true,
            message: 'Conversation created successfully',
            data: { conversation: leanNew }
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
            .populate('relatedBooking', 'bookingNumber status startDate endDate')
            .populate('relatedVehicle', 'make model year images')
            .sort({ 'lastMessage.timestamp': -1 })
            .skip(skip)
            .limit(parseInt(limit))
            .lean();

        await hydrateConversationsList(conversations);

        const viewerId = me;

        // Get unread count for current user
        const conversationsWithUnread = conversations.map((convObj) => {
            const unreadCount = convObj.unreadCounts.find(
                (u) => u.user && String(u.user) === viewerId
            );
            return { ...convObj, unreadCount: unreadCount ? unreadCount.count : 0 };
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
            .populate('relatedBooking')
            .populate('relatedVehicle')
            .lean();

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: 'Conversation not found'
            });
        }

        await hydrateConversationsList([conversation]);

        const viewerId = viewerMongoId(req);
        const unreadCount = conversation.unreadCounts.find(
            (u) => u.user && String(u.user) === viewerId
        );

        const convObj = { ...conversation, unreadCount: unreadCount ? unreadCount.count : 0 };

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

        const msgLean = await Message.findById(message._id).lean();
        await hydrateMessageDocuments([msgLean]);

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
            message: msgLean,
            conversation,
            senderId: me,
            senderDisplayName,
            tempId: null,
        });

        return res.status(201).json({
            success: true,
            message: 'Message sent',
            data: { message: msgLean }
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
                path: 'replyTo.message',
                select: 'content sender createdAt'
            })
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean();

        const chronological = [...messagesDescending].reverse();
        await hydrateMessageDocuments(chronological);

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

        const messages = await Message.find(filter).sort({ createdAt: -1 }).limit(50).lean();
        await hydrateMessageDocuments(messages);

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
