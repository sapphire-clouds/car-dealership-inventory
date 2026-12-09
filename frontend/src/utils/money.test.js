import { formatCents, dollarsToCents } from './money.js';

describe('formatCents', () => {
  it.each([
    [2899900, '$28,999.00'],
    [5, '$0.05'],
    [0, '$0.00'],
    [-150, '-$1.50'],
  ])('formats %i cents as %s', (cents, expected) => {
    expect(formatCents(cents)).toBe(expected);
  });

  it('returns an em dash for missing values', () => {
    expect(formatCents(null)).toBe('—');
    expect(formatCents(undefined)).toBe('—');
  });
});

describe('dollarsToCents', () => {
  it.each([
    ['28999', 2899900],
    ['28,999.99', 2899999],
    ['$1,000.5', 100050],
    ['0.10', 10],
    [' 12.345 ', 1235],
  ])('parses %s to %i cents', (input, expected) => {
    expect(dollarsToCents(input)).toBe(expected);
  });

  it.each(['', 'abc', '1.2.3', null])('returns NaN for %s', (input) => {
    expect(dollarsToCents(input)).toBeNaN();
  });
});
