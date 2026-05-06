const rateLimit = require('express-rate-limit');

/** Per-user JWT limiter for outbound chat REST messages (separate from global /api IP cap). */
const chatSendMessageLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: process.env.NODE_ENV === 'production' ? 120 : 400,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'You are sending messages too quickly. Wait a moment and try again.'
    },
    // Avoid req.ip fallback: express-rate-limit v8 rejects custom keyGenerators that
    // reference req.ip without ipKeyGenerator (IPv6 bypass warning). Chat is JWT-only.
    keyGenerator: (req) => {
        const u = req.user;
        const id = u?._id ?? u?.id;
        return id ? `chat:${String(id)}` : 'chat:anon';
    }
});

module.exports = {
    chatSendMessageLimiter
};
