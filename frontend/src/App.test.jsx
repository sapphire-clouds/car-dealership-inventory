import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App.jsx';
import { jsonResponse, page, routeFetch } from './test/http.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderAt(route) {
  routeFetch({
    'GET /api/reports/summary': () =>
      jsonResponse({
        total_vehicles: 0,
        active_vehicles: 0,
        total_units: 0,
        inventory_value_cents: 0,
        revenue_cents: 0,
        units_sold: 0,
        low_stock_count: 0,
      }),
    'GET /api/reports/low-stock': () => jsonResponse({ threshold: 2, items: [] }),
    'GET /api/reports/sales': () => jsonResponse({ group_by: 'day', buckets: [] }),
    'GET /api/reports/inventory-by-make': () => jsonResponse({ buckets: [] }),
    'GET /api/vehicles': () => jsonResponse(page([])),
    'GET /api/purchases': () => jsonResponse(page([])),
    'GET /api/restocks': () => jsonResponse(page([])),
  });
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
    </MemoryRouter>,
  );
}

test('renders the shell with a skip link and navigation', () => {
  renderAt('/');

  expect(screen.getByRole('link', { name: /skip to content/i })).toHaveAttribute('href', '#main');
  const nav = screen.getByRole('navigation', { name: /main/i });
  for (const name of ['Dashboard', 'Inventory', 'Purchases', 'Restocks']) {
    expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
  }
  expect(screen.getByRole('heading', { level: 1, name: /dashboard/i })).toBeInTheDocument();
});

test('navigates between pages and marks the current link', async () => {
  const user = userEvent.setup();
  renderAt('/');
  const nav = screen.getByRole('navigation', { name: /main/i });

  await user.click(within(nav).getByRole('link', { name: 'Inventory' }));
  expect(screen.getByRole('heading', { level: 1, name: /inventory/i })).toBeInTheDocument();
  expect(within(nav).getByRole('link', { name: 'Inventory' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  await user.click(within(nav).getByRole('link', { name: 'Purchases' }));
  expect(screen.getByRole('heading', { level: 1, name: /purchases/i })).toBeInTheDocument();

  await user.click(within(nav).getByRole('link', { name: 'Restocks' }));
  expect(screen.getByRole('heading', { level: 1, name: /restocks/i })).toBeInTheDocument();
});

test('shows a not-found page for unknown routes', () => {
  renderAt('/nope');

  expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
});
