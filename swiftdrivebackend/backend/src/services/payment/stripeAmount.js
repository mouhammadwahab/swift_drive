/**
 * Stripe amounts are in the smallest currency unit (e.g. cents), except zero-decimal currencies.
 * @see https://docs.stripe.com/currencies
 */
const ZERO_DECIMAL = new Set([
    'bif',
    'clp',
    'djf',
    'gnf',
    'jpy',
    'kmf',
    'krw',
    'mga',
    'pyg',
    'rwf',
    'vnd',
    'vuv',
    'xaf',
    'xof',
    'xpf'
]);

function fromStripeMinorAmount(minor, currency) {
    const code = String(currency || 'usd').toLowerCase();
    const n = Number(minor) || 0;
    if (ZERO_DECIMAL.has(code)) {
        return n;
    }
    return Math.round(n) / 100;
}

function toStripeAmount(amount, currency) {
    if (amount == null || Number.isNaN(Number(amount))) {
        throw new Error('Invalid amount for Stripe');
    }
    const code = String(currency || 'usd').toLowerCase();
    const n = Number(amount);
    if (ZERO_DECIMAL.has(code)) {
        return Math.round(n);
    }
    return Math.round(n * 100);
}

module.exports = { toStripeAmount, fromStripeMinorAmount, ZERO_DECIMAL };
