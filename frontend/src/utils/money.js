// The API stores money as integer cents (ADR 0002); the UI shows and accepts dollars.
const formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function formatCents(cents) {
  if (cents === null || cents === undefined) return '—';
  return formatter.format(cents / 100);
}

export function dollarsToCents(input) {
  if (typeof input !== 'string') return NaN;
  const cleaned = input.trim().replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d*)?$/.test(cleaned)) return NaN;
  return Math.round(Number(cleaned) * 100);
}
