import { act, screen, within } from '@testing-library/react';
import DashboardPage from './DashboardPage.jsx';
import { errorResponse, jsonResponse, routeFetch } from '../test/http.js';
import { VEHICLE, renderWithProviders } from '../test/render.jsx';

const SUMMARY = {
  total_vehicles: 40,
  active_vehicles: 37,
  total_units: 152,
  inventory_value_cents: 431250000,
  revenue_cents: 129990000,
  units_sold: 48,
  low_stock_count: 1,
};

const CHARTS = {
  'GET /api/reports/sales': () => jsonResponse({ group_by: 'day', buckets: [] }),
  'GET /api/reports/inventory-by-make': () => jsonResponse({ buckets: [] }),
};

afterEach(() => {
  vi.unstubAllGlobals();
});

test('shows summary cards and the low-stock list', async () => {
  routeFetch({
    'GET /api/reports/summary': () => jsonResponse(SUMMARY),
    'GET /api/reports/low-stock': () =>
      jsonResponse({ threshold: 2, items: [{ ...VEHICLE, quantity: 1 }] }),
    ...CHARTS,
  });
  renderWithProviders(<DashboardPage />);

  const cards = await screen.findByRole('list', { name: /summary/i });
  expect(within(cards).getByText('Inventory value').closest('li')).toHaveTextContent(
    '$4,312,500.00',
  );
  expect(within(cards).getByText('Units in stock').closest('li')).toHaveTextContent('152');
  expect(within(cards).getByText('Revenue').closest('li')).toHaveTextContent('$1,299,900.00');
  expect(within(cards).getByText('Units sold').closest('li')).toHaveTextContent('48');
  expect(within(cards).getByText('Active vehicles').closest('li')).toHaveTextContent('37');

  const low = await screen.findByRole('region', { name: /low stock/i });
  expect(within(low).getByText('2024 Toyota Camry XLE')).toBeInTheDocument();
  expect(within(low).getByText('Low stock (1)')).toBeInTheDocument();
});

test('shows an empty low-stock state and summary errors', async () => {
  routeFetch({
    'GET /api/reports/summary': () => errorResponse(503, 'SERVICE_UNAVAILABLE', 'DB down'),
    'GET /api/reports/low-stock': () => jsonResponse({ threshold: 2, items: [] }),
    ...CHARTS,
  });
  renderWithProviders(<DashboardPage />);

  expect(await screen.findByText(/every active vehicle is well stocked/i)).toBeInTheDocument();
  expect(await screen.findByRole('alert')).toHaveTextContent('DB down');
});

test('includes both charts', async () => {
  routeFetch({
    'GET /api/reports/summary': () => jsonResponse(SUMMARY),
    'GET /api/reports/low-stock': () => jsonResponse({ threshold: 2, items: [] }),
    ...CHARTS,
  });
  renderWithProviders(<DashboardPage />);

  // The charts are a lazy chunk (Recharts); allow for its first import under load.
  expect(
    await screen.findByRole('figure', { name: /units sold/i }, { timeout: 5000 }),
  ).toBeInTheDocument();
  expect(
    await screen.findByRole('figure', { name: /inventory value by make/i }),
  ).toBeInTheDocument();
});

test('loads the charts only once they near the viewport', async () => {
  let notify;
  vi.stubGlobal(
    'IntersectionObserver',
    vi.fn(function IntersectionObserver(callback) {
      notify = callback;
      this.observe = vi.fn();
      this.disconnect = vi.fn();
    }),
  );
  const fetchMock = routeFetch({
    'GET /api/reports/summary': () => jsonResponse(SUMMARY),
    'GET /api/reports/low-stock': () => jsonResponse({ threshold: 2, items: [] }),
    ...CHARTS,
  });
  renderWithProviders(<DashboardPage />);
  await screen.findByRole('list', { name: /summary/i });

  expect(screen.queryByRole('figure', { name: /units sold/i })).not.toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/reports/sales'))).toBe(
    false,
  );

  act(() => notify([{ isIntersecting: true }]));
  expect(
    await screen.findByRole('figure', { name: /units sold/i }, { timeout: 5000 }),
  ).toBeInTheDocument();
});
