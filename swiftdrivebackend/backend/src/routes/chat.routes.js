const express = require('express');
const router = express.Router();
const {
    getOrCreateConversation,
    getConversations,
    getConversationById,
    archiveConversation,
    deleteConversation,
    getMessages,
    sendConversationMessage,
    searchMessages,
    getUnreadCount,
    markConversationAsRead,
    uploadMedia
} = require('../controllers/chat.controller');
const { protect } = require('../middlewares/auth');
const { chatSendMessageLimiter } = require('../middlewares/chatSendRateLimit');
const { uploadChatFile } = require('../middlewares/upload');

/**
 * CHAT ROUTES
 * 
 * Base URL: /api/chat
 * All routes require authentication
 * 
 * REST API endpoints for:
 * - Conversation management
 * - Message history
 * - Media uploads
 * 
 * Real-time messaging handled by Socket.IO
 */

// ==================== CONVERSATION ROUTES ====================

// Get or create conversation
router.post('/conversations', protect, getOrCreateConversation);

// Get all user conversations
router.get('/conversations', protect, getConversations);

// Get unread messages count
router.get('/unread-count', protect, getUnreadCount);

// Get single conversation
router.get('/conversations/:id', protect, getConversationById);

// Archive conversation
router.put('/conversations/:id/archive', protect, archiveConversation);

// Mark conversation as read
router.put('/conversations/:id/mark-read', protect, markConversationAsRead);

// Delete conversation (leave)
router.delete('/conversations/:id', protect, deleteConversation);

// ==================== MESSAGE ROUTES ====================

// Get messages in conversation
router.get('/conversations/:id/messages', protect, getMessages);

// Send text message (REST fallback for web portals; Socket.IO remains primary for mobile)
router.post('/conversations/:id/messages', protect, chatSendMessageLimiter, sendConversationMessage);

// Search messages in conversation
router.get('/conversations/:id/messages/search', protect, searchMessages);

// ==================== MEDIA ROUTES ====================

// Upload media (images, files) for chat
router.post('/upload', protect, uploadChatFile, uploadMedia);

module.exports = router;
