import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import VehicleDetailPage from './VehicleDetailPage.jsx';
import { errorResponse, jsonResponse, lastQuery, page, routeFetch } from '../test/http.js';
import { VEHICLE, renderWithProviders } from '../test/render.jsx';

// The API lists the ledger oldest first (ORDER BY id), so the fixture does too.
const MOVEMENTS = [
  {
    id: 1,
    vehicle_id: 3,
    delta: 4,
    reason: 'initial',
    reference_id: null,
    note: null,
    created_at: '2026-12-01T10:00:00Z',
  },
  {
    id: 2,
    vehicle_id: 3,
    delta: -2,
    reason: 'purchase',
    reference_id: 17,
    note: null,
    created_at: '2026-12-02T09:00:00Z',
  },
  {
    id: 3,
    vehicle_id: 3,
    delta: 5,
    reason: 'restock',
    reference_id: 8,
    note: null,
    created_at: '2026-12-03T09:00:00Z',
  },
  {
    id: 4,
    vehicle_id: 3,
    delta: -1,
    reason: 'adjustment',
    reference_id: null,
    note: 'Hail damage',
    created_at: '2026-12-04T09:00:00Z',
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderDetail(handlers = {}) {
  const fetchMock = routeFetch({
    'GET /api/vehicles/3': () => jsonResponse(VEHICLE, 200, { ETag: '"2"' }),
    'GET /api/vehicles/3/movements': () => jsonResponse(page(MOVEMENTS, { total: 24 })),
    ...handlers,
  });
  renderWithProviders(
    <Routes>
      <Route path="/vehicles/:id" element={<VehicleDetailPage />} />
    </Routes>,
    { route: '/vehicles/3' },
  );
  return fetchMock;
}

test('shows the vehicle and its stock movement timeline', async () => {
  renderDetail();

  expect(
    await screen.findByRole('heading', { level: 1, name: '2024 Toyota Camry XLE' }),
  ).toBeInTheDocument();
  expect(screen.getByText('$28,999.00')).toBeInTheDocument();
  expect(screen.getByText('In stock (4)')).toBeInTheDocument();
  expect(screen.getByText('Silver')).toBeInTheDocument();

  const timeline = await screen.findByRole('list', { name: /stock movements/i });
  // Newest first in the assertions below, so reverse the rendered (chronological) order.
  const items = within(timeline).getAllByRole('listitem').reverse();
  expect(items).toHaveLength(4);
  expect(items[0]).toHaveTextContent('−1');
  expect(items[0]).toHaveTextContent('Manual adjustment');
  expect(items[0]).toHaveTextContent('Hail damage');
  expect(items[1]).toHaveTextContent('+5');
  expect(items[1]).toHaveTextContent('Restock #8');
  expect(items[2]).toHaveTextContent('−2');
  expect(items[2]).toHaveTextContent('Purchase #17');
  expect(items[3]).toHaveTextContent('+4');
  expect(items[3]).toHaveTextContent('Initial stock');
  expect(items[3]).toHaveTextContent('2026-12-01 10:00 UTC');
});

test('pages through the timeline', async () => {
  const user = userEvent.setup();
  const fetchMock = renderDetail();
  await screen.findByRole('list', { name: /stock movements/i });

  await user.click(screen.getByRole('button', { name: /next/i }));

  await waitFor(() => expect(lastQuery(fetchMock, '/api/vehicles/3/movements').page).toBe('2'));
});

test('explains a missing vehicle', async () => {
  routeFetch({
    'GET /api/vehicles/3': () => errorResponse(404, 'NOT_FOUND', 'Vehicle 3 not found'),
    'GET /api/vehicles/3/movements': () => errorResponse(404, 'NOT_FOUND', 'Vehicle 3 not found'),
  });
  renderWithProviders(
    <Routes>
      <Route path="/vehicles/:id" element={<VehicleDetailPage />} />
    </Routes>,
    { route: '/vehicles/3' },
  );

  expect(await screen.findByRole('heading', { name: /vehicle not found/i })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /back to inventory/i })).toHaveAttribute(
    'href',
    '/vehicles',
  );
});

test('adjusts stock with a reason', async () => {
  const user = userEvent.setup();
  const fetchMock = renderDetail({
    'POST /api/vehicles/3/adjust': () =>
      jsonResponse({ ...MOVEMENTS[3], id: 5, delta: -2, note: 'Flood' }, 201),
  });
  await screen.findByRole('heading', { level: 1 });

  await user.click(screen.getByRole('button', { name: /adjust stock/i }));
  const dialog = screen.getByRole('dialog', { name: /adjust stock/i });
  await user.type(within(dialog).getByLabelText(/change/i), '-2');
  await user.type(within(dialog).getByLabelText(/reason/i), 'Flood');
  await user.click(within(dialog).getByRole('button', { name: /save adjustment/i }));

  expect(await screen.findByText(/stock adjusted by −2/i)).toBeInTheDocument();
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
  expect(JSON.parse(call[1].body)).toEqual({ delta: -2, reason: 'Flood' });
});

test('offers purchase, restock and edit actions', async () => {
  const user = userEvent.setup();
  renderDetail();
  await screen.findByRole('heading', { level: 1 });

  await user.click(screen.getByRole('button', { name: /^purchase$/i }));
  expect(screen.getByRole('dialog', { name: /record purchase/i })).toBeInTheDocument();
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: /^restock$/i }));
  expect(screen.getByRole('dialog', { name: /restock/i })).toBeInTheDocument();
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: /^edit$/i }));
  expect(screen.getByRole('dialog', { name: /edit vehicle/i })).toBeInTheDocument();
});
