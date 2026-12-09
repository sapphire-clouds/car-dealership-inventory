import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PurchasesPage from './PurchasesPage.jsx';
import RestocksPage from './RestocksPage.jsx';
import { jsonResponse, lastQuery, page, routeFetch } from '../test/http.js';
import { renderWithProviders } from '../test/render.jsx';

const PURCHASE = {
  id: 17,
  vehicle_id: 3,
  customer_name: 'Asha Rao',
  customer_email: 'asha@example.com',
  quantity: 2,
  unit_price_cents: 2899900,
  total_cents: 5799800,
  created_at: '2026-06-03T14:22:00Z',
};
const RESTOCK = {
  id: 8,
  vehicle_id: 3,
  quantity: 5,
  unit_cost_cents: 2450000,
  supplier: 'Toyota NA',
  created_at: '2026-06-04T09:00:00Z',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

test('purchases history lists sales and paginates', async () => {
  const user = userEvent.setup();
  const fetchMock = routeFetch({
    'GET /api/purchases': () => jsonResponse(page([PURCHASE], { total: 30 })),
  });
  renderWithProviders(<PurchasesPage />);

  const table = await screen.findByRole('table', { name: /purchases/i });
  const row = within(table).getAllByRole('row')[1];
  expect(row).toHaveTextContent('Asha Rao');
  expect(row).toHaveTextContent('asha@example.com');
  expect(row).toHaveTextContent('$57,998.00');
  expect(row).toHaveTextContent('2026-06-03');
  expect(within(row).getByRole('link', { name: '#3' })).toHaveAttribute('href', '/vehicles/3');

  await user.click(screen.getByRole('button', { name: /next/i }));
  await waitFor(() => expect(lastQuery(fetchMock, '/api/purchases').page).toBe('2'));
});

test('restocks history lists deliveries and shows an empty state', async () => {
  routeFetch({ 'GET /api/restocks': () => jsonResponse(page([RESTOCK])) });
  renderWithProviders(<RestocksPage />);

  const table = await screen.findByRole('table', { name: /restocks/i });
  const row = within(table).getAllByRole('row')[1];
  expect(row).toHaveTextContent('Toyota NA');
  expect(row).toHaveTextContent('$24,500.00');
  expect(row).toHaveTextContent('5');
});

test('empty histories say so', async () => {
  routeFetch({
    'GET /api/purchases': () => jsonResponse(page([])),
    'GET /api/restocks': () => jsonResponse(page([])),
  });
  renderWithProviders(
    <>
      <PurchasesPage />
      <RestocksPage />
    </>,
  );

  expect(await screen.findByText(/no purchases yet/i)).toBeInTheDocument();
  expect(await screen.findByText(/no restocks yet/i)).toBeInTheDocument();
});
