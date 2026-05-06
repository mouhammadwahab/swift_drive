/**
 * @param {number|string|undefined|null} amount
 * @param {string} [currency] — ISO 4217; falls back to PKR
 */
export function formatMoney(amount, currency = 'PKR') {
  const n = Number(amount);
  const code =
    typeof currency === 'string' && currency.length === 3 ? currency.toUpperCase() : 'PKR';
  if (!Number.isFinite(n)) return `${code} 0`;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0,
    }).format(n);
  } catch {
    return `${code} ${Math.round(n)}`;
  }
}
