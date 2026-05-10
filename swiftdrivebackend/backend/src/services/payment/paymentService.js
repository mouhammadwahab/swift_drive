const mongoose = require('mongoose');
const { getStripe } = require('./stripeClient');
const { toStripeAmount, fromStripeMinorAmount } = require('./stripeAmount');
const { Payment, Booking } = require('../../models');
const { notifyAdminAnalyticsChanged } = require('../adminAnalyticsRealtime');

function sameCustomer(paymentCustomerId, userId) {
    return String(paymentCustomerId) === String(userId);
}

/**
 * Create or reuse a Stripe PaymentIntent for a pending Payment document.
 * @param {string} paymentId - Mongo _id of Payment
 * @param {string} customerUserId - Mongo _id of User (customer)
 */
async function createOrRetrievePaymentIntent(paymentId, customerUserId) {
    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        const err = new Error('Invalid payment id');
        err.statusCode = 400;
        throw err;
    }

    const payment = await Payment.findById(paymentId);
    if (!payment) {
        const err = new Error('Payment not found');
        err.statusCode = 404;
        throw err;
    }

    if (!sameCustomer(payment.customer, customerUserId)) {
        const err = new Error('Not authorized for this payment');
        err.statusCode = 403;
        throw err;
    }

    if (payment.status !== 'pending' && payment.status !== 'processing') {
        const err = new Error('Payment cannot be charged in its current state');
        err.statusCode = 400;
        throw err;
    }

    if (payment.paymentGateway !== 'stripe') {
        const err = new Error('Payment is not configured for Stripe');
        err.statusCode = 400;
        throw err;
    }

    const stripe = getStripe();
    const amount = toStripeAmount(payment.amount, payment.currency);
    const currency = String(payment.currency || 'usd').toLowerCase();

    if (payment.stripePaymentIntentId) {
        const existing = await stripe.paymentIntents.retrieve(payment.stripePaymentIntentId);
        const actionable = ['requires_payment_method', 'requires_confirmation', 'requires_action'].includes(
            existing.status
        );
        if (actionable && existing.client_secret) {
            return { clientSecret: existing.client_secret, paymentIntentId: existing.id };
        }
        if (existing.status === 'succeeded') {
            const err = new Error('Payment already completed');
            err.statusCode = 400;
            throw err;
        }
    }

    const idempotencyKey = `pi_create_${paymentId}_${amount}_${currency}`;

    const intent = await stripe.paymentIntents.create(
        {
            amount,
            currency,
            automatic_payment_methods: { enabled: true },
            metadata: {
                paymentId: String(payment._id),
                bookingId: String(payment.booking),
                customerId: String(payment.customer)
            }
        },
        { idempotencyKey: idempotencyKey.slice(0, 255) }
    );

    payment.stripePaymentIntentId = intent.id;
    payment.status = 'processing';
    await payment.save();

    return { clientSecret: intent.client_secret, paymentIntentId: intent.id };
}

async function markPaymentFailed(payment, booking, reason) {
    payment.status = 'failed';
    payment.errorDetails = {
        code: 'payment_failed',
        message: reason || 'Payment failed',
        timestamp: new Date()
    };
    await payment.save();

    if (booking) {
        booking.payment = booking.payment || {};
        booking.payment.status = 'failed';
        await booking.save();
    }
}

async function markPaymentSucceeded(payment, intent) {
    const booking = await Booking.findById(payment.booking);
    if (!booking) {
        throw new Error(`Booking ${payment.booking} not found for payment ${payment._id}`);
    }

    let charge = intent.latest_charge;
    if (charge && typeof charge === 'string') {
        const stripe = getStripe();
        charge = await stripe.charges.retrieve(charge);
    }

    payment.status = 'completed';
    payment.transactionId = intent.id;
    payment.paymentDate = new Date();
    payment.gatewayResponse = {
        id: intent.id,
        status: intent.status,
        amount_received: intent.amount_received,
        currency: intent.currency
    };

    if (charge && typeof charge === 'object') {
        payment.transactionId = charge.id || payment.transactionId;
        if (charge.payment_method_details?.card) {
            const card = charge.payment_method_details.card;
            payment.paymentMethod = payment.paymentMethod || { type: 'card' };
            payment.paymentMethod.type = 'card';
            payment.paymentMethod.cardDetails = {
                last4: card.last4,
                brand: card.brand,
                expiryMonth: card.exp_month,
                expiryYear: card.exp_year
            };
        }
    }

    await payment.save();

    booking.payment = booking.payment || {};
    booking.payment.status = 'paid';
    booking.payment.method = 'card';
    booking.payment.transactionId = payment.transactionId;
    booking.payment.paidAt = new Date();
    if (booking.status === 'pending') {
        booking.status = 'confirmed';
    }
    await booking.save();
    notifyAdminAnalyticsChanged();
}

/**
 * @param {import('stripe').Stripe.Event} event
 */
async function handleStripeWebhookEvent(event) {
    const stripe = getStripe();

    switch (event.type) {
        case 'payment_intent.succeeded': {
            const intent = event.data.object;
            const payment = await Payment.findOne({ stripePaymentIntentId: intent.id });
            if (!payment) {
                console.warn('Stripe webhook: no Payment for intent', intent.id);
                return;
            }
            if (payment.status === 'completed') {
                return;
            }
            await markPaymentSucceeded(payment, intent);
            break;
        }
        case 'payment_intent.payment_failed': {
            const intent = event.data.object;
            const payment = await Payment.findOne({ stripePaymentIntentId: intent.id });
            if (!payment) {
                return;
            }
            const booking = await Booking.findById(payment.booking);
            const msg = intent.last_payment_error?.message || 'Payment failed';
            await markPaymentFailed(payment, booking, msg);
            break;
        }
        case 'charge.refunded': {
            const charge = event.data.object;
            const intentId = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;
            if (!intentId) return;
            const intent = await stripe.paymentIntents.retrieve(intentId);
            const payment = await Payment.findOne({ stripePaymentIntentId: intent.id });
            if (!payment) return;

            const curr = payment.currency || 'usd';
            const refundedMajor = fromStripeMinorAmount(charge.amount_refunded, curr);
            const chargeTotalMinor = charge.amount || 0;
            const chargeTotalMajor = fromStripeMinorAmount(chargeTotalMinor, curr);

            if (refundedMajor >= chargeTotalMajor - 1e-9) {
                payment.status = 'refunded';
                payment.refund = {
                    ...payment.refund,
                    amount: payment.amount,
                    refundedAt: new Date(),
                    status: 'processed'
                };
            } else if (refundedMajor > 0) {
                payment.status = 'partially_refunded';
                payment.refund = {
                    ...payment.refund,
                    amount: refundedMajor,
                    refundedAt: new Date(),
                    status: 'processed'
                };
            }
            await payment.save();

            const booking = await Booking.findById(payment.booking);
            if (booking) {
                booking.payment = booking.payment || {};
                if (payment.status === 'refunded') {
                    booking.payment.status = 'refunded';
                } else {
                    booking.payment.status = 'partially_refunded';
                }
                booking.payment.refundAmount = payment.refund?.amount || 0;
                await booking.save();
            }
            notifyAdminAnalyticsChanged();
            break;
        }
        default:
            break;
    }
}

/**
 * After the mobile Payment Sheet succeeds, Stripe may not have delivered
 * `payment_intent.succeeded` to our webhook yet (common on localhost).
 * Verify the intent with Stripe and mark our Payment + Booking as paid.
 */
async function syncPaymentIntentFromStripe(paymentId, customerUserId) {
    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        const err = new Error('Invalid payment id');
        err.statusCode = 400;
        throw err;
    }

    const payment = await Payment.findById(paymentId);
    if (!payment) {
        const err = new Error('Payment not found');
        err.statusCode = 404;
        throw err;
    }

    if (!sameCustomer(payment.customer, customerUserId)) {
        const err = new Error('Not authorized for this payment');
        err.statusCode = 403;
        throw err;
    }

    if (payment.status === 'completed') {
        return { status: 'completed', synced: false };
    }

    if (payment.paymentGateway !== 'stripe') {
        const err = new Error('Payment is not configured for Stripe');
        err.statusCode = 400;
        throw err;
    }

    if (!payment.stripePaymentIntentId) {
        const err = new Error('No Stripe PaymentIntent on this payment yet');
        err.statusCode = 400;
        throw err;
    }

    const stripe = getStripe();
    const intent = await stripe.paymentIntents.retrieve(payment.stripePaymentIntentId);

    if (intent.status === 'succeeded') {
        await markPaymentSucceeded(payment, intent);
        return { status: 'completed', synced: true };
    }

    const err = new Error(`Payment not completed yet (Stripe: ${intent.status})`);
    err.statusCode = 409;
    throw err;
}

module.exports = {
    createOrRetrievePaymentIntent,
    handleStripeWebhookEvent,
    syncPaymentIntentFromStripe
};
