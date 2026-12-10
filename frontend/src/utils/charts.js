const DAY_MS = 24 * 60 * 60 * 1000;
const isoDay = (date) => date.toISOString().slice(0, 10);

/** Inclusive window of `days` UTC dates ending today: { from, to } as YYYY-MM-DD. */
export function lastDays(days, now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { from: isoDay(new Date(end.getTime() - (days - 1) * DAY_MS)), to: isoDay(end) };
}

/** One point per day in the window; days without sales are real zeros, not gaps. */
export function fillDays(buckets, { from, to }) {
  const byDay = new Map(buckets.map((b) => [b.key, b]));
  const points = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY_MS) {
    const day = isoDay(new Date(t));
    const bucket = byDay.get(day);
    points.push({ day, units: bucket?.units ?? 0, revenue_cents: bucket?.revenue_cents ?? 0 });
  }
  return points;
}

/**
 * Makes with stock value, largest first (input is sorted that way): the `keep` largest,
 * then the rest folded into one "Other" bar. A lone leftover make keeps its own bar.
 */
export function foldOther(buckets, keep) {
  const valued = buckets.filter((b) => b.value_cents > 0);
  if (valued.length <= keep + 1) return valued;
  const rest = valued.slice(keep);
  return [
    ...valued.slice(0, keep),
    {
      make: `Other (${rest.length} makes)`,
      units: rest.reduce((sum, b) => sum + b.units, 0),
      value_cents: rest.reduce((sum, b) => sum + b.value_cents, 0),
    },
  ];
}

const compactFormats = [0, 1].map(
  (digits) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      notation: 'compact',
      maximumFractionDigits: digits,
    }),
);

/** Axis and bar-end labels: $999, $123K, $4.3M (a decimal only below 10 of a unit). */
export function compactCents(cents) {
  const dollars = cents / 100;
  let lead = Math.abs(dollars);
  while (lead >= 1000) lead /= 1000;
  return compactFormats[lead < 10 && Math.abs(dollars) >= 1000 ? 1 : 0].format(dollars);
}

const shortDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function formatDay(day) {
  return shortDay.format(new Date(`${day}T00:00:00Z`));
}
