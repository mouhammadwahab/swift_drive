const { getIO } = require('../config/socket');
const { User, ServiceProvider } = require('../models');
const { sendPushNotification } = require('./notificationService');

/**
 * Push + personal-room Socket.IO events for everyone except in-room `new_message`
 * (which targets the conversation id room).
 */
async function notifyChatRecipients(io, conversation, message, senderId, senderDisplayName) {
    const cid = String(conversation._id);
    const sid = String(senderId);
    const others = (conversation.participants || []).filter(
        (p) => p.user.toString() !== sid && p.isActive
    );

    const title = String(senderDisplayName || 'New message').substring(0, 200);
    const bodyText = String(
        message.content?.text || 'You have a new message'
    ).substring(0, 400);

    for (const p of others) {
        const pid = p.user.toString();
        io.to(pid).emit('new_message_notification', {
            conversationId: cid,
            message,
            sender: {
                id: sid,
                name: senderDisplayName || 'Someone',
            },
        });

        try {
            let token = null;
            if (p.userModel === 'ServiceProvider') {
                const doc = await ServiceProvider.findById(p.user).select('deviceToken');
                token = doc?.deviceToken;
            } else if (p.userModel === 'User') {
                const doc = await User.findById(p.user).select('deviceToken');
                token = doc?.deviceToken;
            }
            if (token) {
                await sendPushNotification(token, title, bodyText, {
                    type: 'chat',
                    conversationId: cid,
                    messageId: String(message._id),
                    senderName: String(senderDisplayName || '').substring(0, 100),
                });
            }
        } catch (e) {
            console.warn('Chat FCM skipped:', e.message);
        }
    }
}

/**
 * Broadcast a persisted chat message over Socket.IO (conversation room + sender
 * `message_sent` + other participants `new_message_notification`) and best-effort FCM.
 *
 * @param {object} params
 * @param {import('mongoose').Document} params.message - populated Message doc
 * @param {import('mongoose').Document} params.conversation - Conversation with participants
 * @param {string} params.senderId - Mongo id string of sender
 * @param {string} params.senderDisplayName - Short label for pushes / payloads
 * @param {string|null} [params.tempId] - optional client temp id for socket senders
 */
async function emitChatMessageCreated({
    message,
    conversation,
    senderId,
    senderDisplayName,
    tempId = null,
}) {
    let io;
    try {
        io = getIO();
    } catch {
        return;
    }

    const cid = String(conversation._id);
    const sid = String(senderId);

    io.to(cid).emit('new_message', {
        message,
        conversationId: cid,
    });

    io.to(sid).emit('message_sent', {
        tempId: tempId ?? undefined,
        message,
    });

    await notifyChatRecipients(io, conversation, message, sid, senderDisplayName);
}

module.exports = {
    emitChatMessageCreated,
};
