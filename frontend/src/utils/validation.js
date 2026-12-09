import { dollarsToCents } from './money.js';

// Mirrors backend/app/schemas.py so users see problems before a round trip (FE-3).
// The server stays authoritative; its field errors are shown the same way.
export const MIN_YEAR = 1980;
export const MAX_QUANTITY = 100_000;
const MAX_PRICE_CENTS = 10_000_000_000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const maxYear = () => new Date().getFullYear() + 1;
const asText = (v) => String(v ?? '').trim();

function wholeNumber(raw) {
  const text = asText(raw);
  return /^-?\d+$/.test(text) ? Number(text) : NaN;
}

function text(errors, key, raw, label, { required = false, max }) {
  const value = asText(raw);
  if (required && !value) errors[key] = `${label} is required`;
  else if (value.length > max) errors[key] = `${label} must be at most ${max} characters`;
  return value;
}

function money(errors, key, raw, label, example) {
  const cents = dollarsToCents(String(raw ?? ''));
  if (Number.isNaN(cents)) errors[key] = `Enter a ${label} in dollars, e.g. ${example}`;
  else if (cents <= 0)
    errors[key] = `${label[0].toUpperCase()}${label.slice(1)} must be greater than $0`;
  else if (cents > MAX_PRICE_CENTS)
    errors[key] = `${label[0].toUpperCase()}${label.slice(1)} must be at most $100,000,000`;
  return cents;
}

export function validateVehicle(form, { withQuantity = true } = {}) {
  const errors = {};
  const value = {
    make: text(errors, 'make', form.make, 'Make', { required: true, max: 50 }),
    model: text(errors, 'model', form.model, 'Model', { required: true, max: 50 }),
    year: wholeNumber(form.year),
    trim: text(errors, 'trim', form.trim, 'Trim', { max: 50 }),
    color: text(errors, 'color', form.color, 'Color', { max: 50 }),
    price_cents: money(errors, 'price_cents', form.price, 'price', '28999.00'),
  };
  if (!(value.year >= MIN_YEAR && value.year <= maxYear())) {
    errors.year = `Year must be between ${MIN_YEAR} and ${maxYear()}`;
  }
  if (withQuantity) {
    value.quantity = asText(form.quantity) === '' ? 0 : wholeNumber(form.quantity);
    if (!(value.quantity >= 0 && value.quantity <= MAX_QUANTITY)) {
      errors.quantity = `Quantity must be a whole number from 0 to ${MAX_QUANTITY}`;
    }
  }
  return { errors, value };
}

export function validatePurchase(form, { available = Infinity } = {}) {
  const errors = {};
  const value = {
    customer_name: text(errors, 'customer_name', form.customer_name, 'Customer name', {
      required: true,
      max: 100,
    }),
    customer_email: asText(form.customer_email),
    quantity: wholeNumber(form.quantity),
  };
  if (!EMAIL.test(value.customer_email) || value.customer_email.length > 254) {
    errors.customer_email = 'Enter a valid email address';
  }
  if (!(value.quantity >= 1)) errors.quantity = 'Quantity must be at least 1';
  else if (value.quantity > available) errors.quantity = `Only ${available} in stock`;
  return { errors, value };
}

export function validateRestock(form) {
  const errors = {};
  const value = {
    quantity: wholeNumber(form.quantity),
    unit_cost_cents: money(errors, 'unit_cost_cents', form.unit_cost, 'cost', '24500.00'),
    supplier: text(errors, 'supplier', form.supplier, 'Supplier', { required: true, max: 100 }),
  };
  if (!(value.quantity >= 1 && value.quantity <= MAX_QUANTITY)) {
    errors.quantity = `Quantity must be a whole number from 1 to ${MAX_QUANTITY}`;
  }
  return { errors, value };
}

export function validateAdjustment(form) {
  const errors = {};
  const value = {
    delta: wholeNumber(form.delta),
    reason: text(errors, 'reason', form.reason, 'Reason', { required: true, max: 200 }),
  };
  if (!Number.isInteger(value.delta) || value.delta === 0) {
    errors.delta = 'Enter a non-zero whole number, e.g. -1 or 5';
  } else if (Math.abs(value.delta) > MAX_QUANTITY) {
    errors.delta = `Change must be between -${MAX_QUANTITY} and ${MAX_QUANTITY}`;
  }
  return { errors, value };
}
