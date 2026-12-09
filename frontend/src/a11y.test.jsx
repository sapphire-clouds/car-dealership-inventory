import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App.jsx';
import { jsonResponse, page, routeFetch } from './test/http.js';
import { VEHICLE } from './test/render.jsx';
import { axeViolations } from './test/axe.js';

const PURCHASE = {
  id: 1,
  vehicle_id: 3,
  customer_name: 'Ada',
  customer_email: 'ada@example.com',
  quantity: 1,
  unit_price_cents: 100,
  total_cents: 100,
  created_at: '2026-12-01T00:00:00Z',
};

beforeEach(() => {
  routeFetch({
    'GET /api/reports/summary': () =>
      jsonResponse({
        total_vehicles: 1,
        active_vehicles: 1,
        total_units: 4,
        inventory_value_cents: 100,
        revenue_cents: 100,
        units_sold: 1,
        low_stock_count: 0,
      }),
    'GET /api/reports/low-stock': () => jsonResponse({ threshold: 2, items: [VEHICLE] }),
    'GET /api/reports/sales': () =>
      jsonResponse({
        group_by: 'day',
        buckets: [{ key: '2026-12-01', units: 1, revenue_cents: 100 }],
      }),
    'GET /api/reports/inventory-by-make': () =>
      jsonResponse({ buckets: [{ make: 'Toyota', units: 4, value_cents: 400 }] }),
    'GET /api/vehicles': () => jsonResponse(page([VEHICLE], { total: 30 })),
    'GET /api/vehicles/3': () => jsonResponse(VEHICLE),
    'GET /api/vehicles/3/movements': () =>
      jsonResponse(
        page([
          {
            id: 1,
            vehicle_id: 3,
            delta: 4,
            reason: 'initial',
            reference_id: null,
            note: null,
            created_at: '2026-12-01T00:00:00Z',
          },
        ]),
      ),
    'GET /api/purchases': () => jsonResponse(page([PURCHASE])),
    'GET /api/restocks': () => jsonResponse(page([])),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderAt(route) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
    </MemoryRouter>,
  );
}

test.each([
  ['/', /dashboard/i, 'Dashboard'],
  ['/vehicles', /inventory/i, 'Inventory'],
  ['/vehicles/3', /2024 toyota camry xle/i, '2024 Toyota Camry XLE'],
  ['/purchases', /purchases/i, 'Purchases'],
  ['/restocks', /restocks/i, 'Restocks'],
])('%s has no axe violations and a page title', async (route, heading, title) => {
  renderAt(route);
  await screen.findByRole('heading', { level: 1, name: heading });
  await screen.findAllByRole(route === '/restocks' ? 'paragraph' : 'link');

  expect(await axeViolations()).toEqual([]);
  expect(document.title).toBe(`${title} · Car Dealership Inventory`);
});

test('dialogs have no axe violations', async () => {
  const user = userEvent.setup();
  renderAt('/vehicles');
  await screen.findByRole('table', { name: /vehicles/i });

  await user.click(screen.getByRole('button', { name: /purchase 2024/i }));
  await user.click(screen.getByRole('button', { name: /confirm purchase/i }));
  expect(await axeViolations()).toEqual([]);
  await user.keyboard('{Escape}');

  await user.click(screen.getByRole('button', { name: /add vehicle/i }));
  await user.click(screen.getByRole('button', { name: /save/i }));
  expect(await axeViolations()).toEqual([]);
});

test('the loading spinner respects reduced motion', async () => {
  renderAt('/vehicles');

  const spinner = screen.getByRole('status').querySelector('[aria-hidden="true"]');
  expect(spinner.className).toContain('motion-safe:animate-spin');
  expect(spinner.className).not.toMatch(/(^|\s)animate-spin/);
});
