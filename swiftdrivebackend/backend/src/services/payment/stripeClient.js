const Stripe = require('stripe');

let stripeSingleton = null;

/**
 * Lazily construct Stripe client so missing keys do not crash boot until payment routes run.
 */
function getStripe() {
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) {
        throw new Error('STRIPE_SECRET_KEY is not configured');
    }
    if (!stripeSingleton) {
        const opts = {};
        if (process.env.STRIPE_API_VERSION) {
            opts.apiVersion = process.env.STRIPE_API_VERSION;
        }
        stripeSingleton = new Stripe(secret, opts);
    }
    return stripeSingleton;
}

function getStripePublishableKey() {
    return process.env.STRIPE_PUBLISHABLE_KEY || '';
}

module.exports = { getStripe, getStripePublishableKey };
