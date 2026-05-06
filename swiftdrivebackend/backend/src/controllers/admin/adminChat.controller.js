const { Conversation, Message } = require('../../models');

/**
 * @desc    Admin read-only: conversation transcript
 * @route   GET /api/admin/chat/transcripts/:conversationId
 * @access  admin
 */
exports.getAdminChatTranscript = async (req, res) => {
    try {
        const { conversationId } = req.params;
        const rawLimit = parseInt(req.query.limit, 10);
        const lim = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 500) : 150;

        const conversation = await Conversation.findById(conversationId)
            .populate({
                path: 'participants.user',
                select: 'firstName lastName email companyName ownerName profilePicture phone'
            })
            .populate('relatedBooking', 'bookingNumber status startDate endDate')
            .populate('relatedVehicle', 'make model year');

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: 'Conversation not found'
            });
        }

        const messages = await Message.find({ conversation: conversationId })
            .populate({
                path: 'sender.user',
                select: 'firstName lastName companyName profilePicture firebaseUid email'
            })
            .sort({ createdAt: 1 })
            .limit(lim);

        res.status(200).json({
            success: true,
            data: { conversation, messages }
        });
    } catch (error) {
        console.error('Admin chat transcript error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load transcript',
            error: error.message
        });
    }
};
