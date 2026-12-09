import {
  validateAdjustment,
  validatePurchase,
  validateRestock,
  validateVehicle,
} from './validation.js';

const NEXT_YEAR = new Date().getFullYear() + 1;
const validVehicle = {
  make: 'Toyota',
  model: 'Camry',
  year: '2024',
  trim: 'XLE',
  color: 'Silver',
  price: '28,999.00',
  quantity: '4',
};

describe('validateVehicle', () => {
  it('accepts a valid vehicle and converts it to the API shape', () => {
    expect(validateVehicle(validVehicle)).toEqual({
      errors: {},
      value: {
        make: 'Toyota',
        model: 'Camry',
        year: 2024,
        trim: 'XLE',
        color: 'Silver',
        price_cents: 2899900,
        quantity: 4,
      },
    });
  });

  it.each([
    ['make', { make: '  ' }, 'Make is required'],
    ['make', { make: 'x'.repeat(51) }, 'Make must be at most 50 characters'],
    ['model', { model: '' }, 'Model is required'],
    ['trim', { trim: 'x'.repeat(51) }, 'Trim must be at most 50 characters'],
    ['year', { year: '1979' }, `Year must be between 1980 and ${NEXT_YEAR}`],
    ['year', { year: String(NEXT_YEAR + 1) }, `Year must be between 1980 and ${NEXT_YEAR}`],
    ['year', { year: '20.5' }, `Year must be between 1980 and ${NEXT_YEAR}`],
    ['price_cents', { price: '0' }, 'Price must be greater than $0'],
    ['price_cents', { price: 'abc' }, 'Enter a price in dollars, e.g. 28999.00'],
    ['price_cents', { price: '100000001' }, 'Price must be at most $100,000,000'],
    ['quantity', { quantity: '-1' }, 'Quantity must be a whole number from 0 to 100000'],
    ['quantity', { quantity: '1.5' }, 'Quantity must be a whole number from 0 to 100000'],
  ])('rejects bad %s: %o', (field, override, message) => {
    const { errors } = validateVehicle({ ...validVehicle, ...override });
    expect(errors[field]).toBe(message);
  });

  it('treats a blank quantity as 0 and blank trim/color as empty', () => {
    const { errors, value } = validateVehicle({
      ...validVehicle,
      quantity: '',
      trim: '',
      color: '',
    });
    expect(errors).toEqual({});
    expect(value).toMatchObject({ quantity: 0, trim: '', color: '' });
  });

  it('can skip quantity for edits', () => {
    const { value } = validateVehicle(
      { ...validVehicle, quantity: 'nope' },
      { withQuantity: false },
    );
    expect(value).not.toHaveProperty('quantity');
  });
});

describe('validatePurchase', () => {
  const valid = { customer_name: ' Ada ', customer_email: 'ada@example.com', quantity: '2' };

  it('accepts a valid purchase within available stock', () => {
    expect(validatePurchase(valid, { available: 3 })).toEqual({
      errors: {},
      value: { customer_name: 'Ada', customer_email: 'ada@example.com', quantity: 2 },
    });
  });

  it.each([
    ['customer_name', { customer_name: '' }, 'Customer name is required'],
    [
      'customer_name',
      { customer_name: 'x'.repeat(101) },
      'Customer name must be at most 100 characters',
    ],
    ['customer_email', { customer_email: 'not-an-email' }, 'Enter a valid email address'],
    ['quantity', { quantity: '0' }, 'Quantity must be at least 1'],
    ['quantity', { quantity: '4' }, 'Only 3 in stock'],
  ])('rejects bad %s: %o', (field, override, message) => {
    expect(validatePurchase({ ...valid, ...override }, { available: 3 }).errors[field]).toBe(
      message,
    );
  });
});

describe('validateRestock', () => {
  const valid = { quantity: '5', unit_cost: '24,500', supplier: ' Toyota NA ' };

  it('accepts a valid restock', () => {
    expect(validateRestock(valid)).toEqual({
      errors: {},
      value: { quantity: 5, unit_cost_cents: 2450000, supplier: 'Toyota NA' },
    });
  });

  it.each([
    ['quantity', { quantity: '0' }, 'Quantity must be a whole number from 1 to 100000'],
    ['unit_cost_cents', { unit_cost: '' }, 'Enter a cost in dollars, e.g. 24500.00'],
    ['supplier', { supplier: '  ' }, 'Supplier is required'],
  ])('rejects bad %s: %o', (field, override, message) => {
    expect(validateRestock({ ...valid, ...override }).errors[field]).toBe(message);
  });
});

describe('validateAdjustment', () => {
  it('accepts a signed change with a reason', () => {
    expect(validateAdjustment({ delta: ' -3 ', reason: ' Hail ' })).toEqual({
      errors: {},
      value: { delta: -3, reason: 'Hail' },
    });
  });

  it.each([
    ['delta', { delta: '0' }, 'Enter a non-zero whole number, e.g. -1 or 5'],
    ['delta', { delta: '1.5' }, 'Enter a non-zero whole number, e.g. -1 or 5'],
    ['delta', { delta: '100001' }, 'Change must be between -100000 and 100000'],
    ['reason', { reason: ' ' }, 'Reason is required'],
    ['reason', { reason: 'x'.repeat(201) }, 'Reason must be at most 200 characters'],
  ])('rejects bad %s: %o', (field, override, message) => {
    const form = { delta: '-1', reason: 'Damage', ...override };
    expect(validateAdjustment(form).errors[field]).toBe(message);
  });
});
