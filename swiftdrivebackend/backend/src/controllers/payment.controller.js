const { getStripe, getStripePublishableKey } = require('../services/payment/stripeClient');
const {
    createOrRetrievePaymentIntent,
    handleStripeWebhookEvent,
    syncPaymentIntentFromStripe
} = require('../services/payment/paymentService');
const { sendSuccess, sendError, asyncHandler } = require('../services/responseService');

/**
 * @route POST /api/payments/:paymentId/create-intent
 */
exports.createPaymentIntent = asyncHandler(async (req, res) => {
    try {
        const { clientSecret, paymentIntentId } = await createOrRetrievePaymentIntent(
            req.params.paymentId,
            req.user._id
        );
        const publishableKey = getStripePublishableKey();
        if (!publishableKey) {
            return sendError(res, 500, 'Stripe publishable key is not configured on the server');
        }
        return sendSuccess(res, 200, 'Payment intent ready', {
            clientSecret,
            paymentIntentId,
            publishableKey
        });
    } catch (e) {
        const code = e.statusCode || 500;
        return sendError(res, code, e.message || 'Failed to create payment intent');
    }
});

/**
 * Call after Payment Sheet succeeds so DB is updated even without Stripe webhooks (e.g. local dev).
 * @route POST /api/payments/:paymentId/sync-intent
 */
exports.syncPaymentIntent = asyncHandler(async (req, res) => {
    try {
        const result = await syncPaymentIntentFromStripe(req.params.paymentId, req.user._id);
        return sendSuccess(res, 200, 'Payment status synced', result);
    } catch (e) {
        const code = e.statusCode || 500;
        return sendError(res, code, e.message || 'Failed to sync payment');
    }
});

/**
 * Raw body route — mounted in server.js before JSON parser.
 * @route POST /api/webhooks/stripe
 */
exports.handleStripeWebhook = async (req, res) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) {
        console.error('STRIPE_WEBHOOK_SECRET missing');
        return res.status(500).send('Webhook not configured');
    }

    const sig = req.headers['stripe-signature'];
    if (!sig) {
        return res.status(400).send('Missing stripe-signature');
    }

    let event;
    try {
        const stripe = getStripe();
        event = stripe.webhooks.constructEvent(req.body, sig, secret);
    } catch (err) {
        console.error('Stripe webhook signature verification failed:', err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    try {
        await handleStripeWebhookEvent(event);
    } catch (err) {
        console.error('Stripe webhook handler error:', err);
        return res.status(500).json({ received: false });
    }

    res.json({ received: true });
};
