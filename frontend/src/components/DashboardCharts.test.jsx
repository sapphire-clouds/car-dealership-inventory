import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InventoryByMakeChart, UnitsSoldChart } from './DashboardCharts.jsx';
import { errorResponse, jsonResponse, lastQuery, routeFetch } from '../test/http.js';
import { renderWithProviders } from '../test/render.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('units sold asks for the last 30 days and offers a table view', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-10T12:00:00Z'), toFake: ['Date'] });
  const user = userEvent.setup();
  const fetchMock = routeFetch({
    'GET /api/reports/sales': () =>
      jsonResponse({
        group_by: 'day',
        buckets: [{ key: '2026-12-09', units: 4, revenue_cents: 11_599_600 }],
      }),
  });
  renderWithProviders(<UnitsSoldChart />);

  const figure = await screen.findByRole('figure', { name: /units sold, last 30 days/i });
  expect(lastQuery(fetchMock, '/api/reports/sales')).toEqual({
    group_by: 'day',
    from: '2026-11-11',
    to: '2026-12-10T23:59:59Z',
  });
  expect(within(figure).getByText(/4 units/i)).toBeInTheDocument();

  await user.click(within(figure).getByRole('button', { name: /show table/i }));
  const table = within(figure).getByRole('table', { name: /units sold/i });
  expect(within(table).getAllByRole('row')).toHaveLength(31);
  expect(within(table).getByText('2026-12-09').closest('tr')).toHaveTextContent('4');
  expect(within(figure).getByRole('button', { name: /show chart/i })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('inventory by make lists makes in the table view', async () => {
  const user = userEvent.setup();
  routeFetch({
    'GET /api/reports/inventory-by-make': () =>
      jsonResponse({
        buckets: [
          { make: 'Toyota', units: 12, value_cents: 34_798_800 },
          { make: 'Honda', units: 9, value_cents: 22_491_000 },
        ],
      }),
  });
  renderWithProviders(<InventoryByMakeChart />);

  const figure = await screen.findByRole('figure', { name: /inventory value by make/i });
  await user.click(within(figure).getByRole('button', { name: /show table/i }));

  const rows = within(within(figure).getByRole('table')).getAllByRole('row');
  expect(rows[1]).toHaveTextContent('Toyota');
  expect(rows[1]).toHaveTextContent('12');
  expect(rows[1]).toHaveTextContent('$347,988.00');
});

test('charts show empty and error states', async () => {
  routeFetch({
    'GET /api/reports/sales': () => jsonResponse({ group_by: 'day', buckets: [] }),
    'GET /api/reports/inventory-by-make': () =>
      errorResponse(503, 'SERVICE_UNAVAILABLE', 'DB down'),
  });
  renderWithProviders(
    <>
      <UnitsSoldChart />
      <InventoryByMakeChart />
    </>,
  );

  expect(await screen.findByText(/no sales in the last 30 days/i)).toBeInTheDocument();
  expect(await screen.findByRole('alert')).toHaveTextContent('DB down');
});
