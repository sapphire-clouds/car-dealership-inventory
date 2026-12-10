import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InventoryPage from './InventoryPage.jsx';
import { errorResponse, jsonResponse, lastQuery, page, routeFetch } from '../test/http.js';
import { VEHICLE, renderWithProviders } from '../test/render.jsx';

const SOLD_OUT = {
  ...VEHICLE,
  id: 4,
  model: 'Corolla',
  trim: '',
  quantity: 0,
  price_cents: 2100000,
};
const OLD = { ...VEHICLE, id: 5, model: 'Prius', status: 'discontinued', quantity: 1 };

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(vehicles = [VEHICLE, SOLD_OUT, OLD], extra = {}) {
  const fetchMock = routeFetch({
    'GET /api/vehicles': () => jsonResponse(page(vehicles, { total: 45 })),
    ...extra,
  });
  renderWithProviders(<InventoryPage />);
  return fetchMock;
}

test('lists vehicles with prices and stock badges', async () => {
  setup();

  const table = await screen.findByRole('table', { name: /vehicles/i });
  const rows = within(table).getAllByRole('row').slice(1);
  expect(rows).toHaveLength(3);
  expect(rows[0]).toHaveTextContent('2024 Toyota Camry XLE');
  expect(rows[0]).toHaveTextContent('$28,999.00');
  expect(within(rows[0]).getByText('In stock (4)')).toBeInTheDocument();
  expect(within(rows[1]).getByText('Out of stock')).toBeInTheDocument();
  expect(within(rows[2]).getByText('Discontinued')).toBeInTheDocument();
});

test('purchase is disabled for sold-out and discontinued vehicles', async () => {
  setup();
  const table = await screen.findByRole('table', { name: /vehicles/i });
  const [camry, corolla, prius] = within(table).getAllByRole('row').slice(1);

  expect(within(camry).getByRole('button', { name: /purchase/i })).toBeEnabled();
  expect(within(corolla).getByRole('button', { name: /purchase/i })).toBeDisabled();
  expect(within(prius).getByRole('button', { name: /purchase/i })).toBeDisabled();
  expect(within(prius).queryByRole('button', { name: /discontinue/i })).not.toBeInTheDocument();
});

test('search, filters, sort and pagination drive the query', async () => {
  const user = userEvent.setup();
  const fetchMock = setup();
  await screen.findByRole('table', { name: /vehicles/i });

  await user.type(screen.getByRole('searchbox', { name: /search/i }), 'camry');
  await user.selectOptions(screen.getByLabelText(/status/i), 'discontinued');
  await user.click(screen.getByLabelText(/in stock only/i));
  await user.selectOptions(screen.getByLabelText(/sort/i), 'price:asc');
  await waitFor(() =>
    expect(lastQuery(fetchMock, '/api/vehicles')).toEqual({
      q: 'camry',
      status: 'discontinued',
      in_stock: 'true',
      sort_by: 'price',
      order: 'asc',
      page: '1',
      page_size: '20',
    }),
  );

  await user.click(await screen.findByRole('button', { name: /next/i }));
  await waitFor(() => expect(lastQuery(fetchMock, '/api/vehicles').page).toBe('2'));

  await user.type(screen.getByRole('searchbox', { name: /search/i }), 'x');
  await waitFor(() => expect(lastQuery(fetchMock, '/api/vehicles').page).toBe('1'));
});

test('keeps every filter change made before the page re-renders', async () => {
  const fetchMock = setup();
  await screen.findByRole('table', { name: /vehicles/i });

  // Both handlers run against the same render, as when a slow device queues input.
  act(() => {
    fireEvent.change(screen.getByLabelText(/status/i), { target: { value: 'discontinued' } });
    fireEvent.click(screen.getByLabelText(/in stock only/i));
  });

  await waitFor(() =>
    expect(lastQuery(fetchMock, '/api/vehicles')).toMatchObject({
      status: 'discontinued',
      in_stock: 'true',
    }),
  );
});

test('shows an empty state', async () => {
  setup([]);

  expect(await screen.findByText(/no vehicles match/i)).toBeInTheDocument();
});

test('shows an error with retry', async () => {
  const user = userEvent.setup();
  let calls = 0;
  routeFetch({
    'GET /api/vehicles': () =>
      ++calls === 1
        ? errorResponse(503, 'SERVICE_UNAVAILABLE', 'Database unavailable')
        : jsonResponse(page([VEHICLE])),
  });
  renderWithProviders(<InventoryPage />);

  expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
  await user.click(screen.getByRole('button', { name: /retry/i }));
  expect(await screen.findByText('2024 Toyota Camry XLE')).toBeInTheDocument();
});

test('opens purchase, restock, edit and add dialogs', async () => {
  const user = userEvent.setup();
  setup();
  const table = await screen.findByRole('table', { name: /vehicles/i });
  const camry = within(table).getAllByRole('row')[1];

  await user.click(within(camry).getByRole('button', { name: /purchase/i }));
  expect(screen.getByRole('dialog', { name: /record purchase/i })).toBeInTheDocument();
  await user.keyboard('{Escape}');

  await user.click(within(camry).getByRole('button', { name: /restock/i }));
  expect(screen.getByRole('dialog', { name: /restock/i })).toBeInTheDocument();
  await user.keyboard('{Escape}');

  await user.click(within(camry).getByRole('button', { name: /edit/i }));
  expect(screen.getByRole('dialog', { name: /edit vehicle/i })).toBeInTheDocument();
  await user.keyboard('{Escape}');

  await user.click(screen.getByRole('button', { name: /add vehicle/i }));
  expect(screen.getByRole('dialog', { name: /add vehicle/i })).toBeInTheDocument();
});

test('discontinues a vehicle after confirmation', async () => {
  const user = userEvent.setup();
  const fetchMock = setup([VEHICLE], {
    'DELETE /api/vehicles/3': () => new Response(null, { status: 204 }),
  });
  const table = await screen.findByRole('table', { name: /vehicles/i });

  await user.click(within(table).getByRole('button', { name: /discontinue/i }));
  const dialog = screen.getByRole('dialog', { name: /discontinue vehicle/i });
  expect(dialog).toHaveTextContent('2024 Toyota Camry XLE');
  await user.click(within(dialog).getByRole('button', { name: /^discontinue$/i }));

  expect(await screen.findByText(/discontinued 2024 toyota camry/i)).toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
});

test('vehicle names link to their detail page', async () => {
  setup([VEHICLE]);

  expect(await screen.findByRole('link', { name: '2024 Toyota Camry XLE' })).toHaveAttribute(
    'href',
    '/vehicles/3',
  );
});
