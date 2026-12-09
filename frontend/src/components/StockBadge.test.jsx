import { render, screen } from '@testing-library/react';
import StockBadge from './StockBadge.jsx';

test.each([
  [{ quantity: 7, status: 'active' }, 'In stock (7)', 'green'],
  [{ quantity: 2, status: 'active' }, 'Low stock (2)', 'amber'],
  [{ quantity: 1, status: 'active' }, 'Low stock (1)', 'amber'],
  [{ quantity: 0, status: 'active' }, 'Out of stock', 'red'],
  [{ quantity: 4, status: 'discontinued' }, 'Discontinued', 'grey'],
])('shows %o as "%s" (%s)', (props, label, tone) => {
  render(<StockBadge {...props} />);

  const badge = screen.getByText(label);
  expect(badge).toHaveAttribute('data-tone', tone);
});

test('respects a custom low-stock threshold', () => {
  render(<StockBadge quantity={4} status="active" lowThreshold={5} />);

  expect(screen.getByText('Low stock (4)')).toHaveAttribute('data-tone', 'amber');
});
