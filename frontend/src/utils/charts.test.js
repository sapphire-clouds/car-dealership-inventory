import { compactCents, fillDays, foldOther, lastDays } from './charts.js';

test('lastDays returns an inclusive UTC window ending today', () => {
  expect(lastDays(30, new Date('2026-12-10T23:30:00Z'))).toEqual({
    from: '2026-11-11',
    to: '2026-12-10',
  });
});

test('fillDays puts a zero on days without sales', () => {
  const buckets = [
    { key: '2026-12-08', units: 3, revenue_cents: 300 },
    { key: '2026-12-10', units: 1, revenue_cents: 100 },
  ];

  expect(fillDays(buckets, { from: '2026-12-07', to: '2026-12-10' })).toEqual([
    { day: '2026-12-07', units: 0, revenue_cents: 0 },
    { day: '2026-12-08', units: 3, revenue_cents: 300 },
    { day: '2026-12-09', units: 0, revenue_cents: 0 },
    { day: '2026-12-10', units: 1, revenue_cents: 100 },
  ]);
});

test('foldOther keeps the largest makes and folds the rest into Other', () => {
  const buckets = ['A', 'B', 'C', 'D'].map((make, i) => ({
    make,
    units: 4 - i,
    value_cents: (4 - i) * 100,
  }));

  expect(foldOther(buckets, 2)).toEqual([
    { make: 'A', units: 4, value_cents: 400 },
    { make: 'B', units: 3, value_cents: 300 },
    { make: 'Other (2 makes)', units: 3, value_cents: 300 },
  ]);
  expect(foldOther(buckets, 4)).toHaveLength(4);
});

test.each([
  [0, '$0'],
  [99_900, '$999'],
  [123_456_00, '$123K'],
  [431_250_000, '$4.3M'],
  [1_200_000_000_00, '$1.2B'],
])('compactCents(%i) is %s', (cents, label) => {
  expect(compactCents(cents)).toBe(label);
});

test('foldOther never folds a single make and drops makes with no value', () => {
  const buckets = [
    { make: 'A', units: 3, value_cents: 300 },
    { make: 'B', units: 2, value_cents: 200 },
    { make: 'C', units: 1, value_cents: 100 },
    { make: 'D', units: 0, value_cents: 0 },
  ];

  expect(foldOther(buckets, 2).map((b) => b.make)).toEqual(['A', 'B', 'C']);
});
