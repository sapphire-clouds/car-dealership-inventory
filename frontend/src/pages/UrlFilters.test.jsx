import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, useNavigate } from 'react-router-dom';
import InventoryPage from './InventoryPage.jsx';
import PurchasesPage from './PurchasesPage.jsx';
import { jsonResponse, lastQuery, page, routeFetch } from '../test/http.js';
import { LocationDisplay, VEHICLE, renderWithProviders } from '../test/render.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

const location = () => screen.getByTestId('location').textContent;

test('inventory filters load from a shared link', async () => {
  const fetchMock = routeFetch({
    'GET /api/vehicles': () => jsonResponse(page([VEHICLE], { total: 60, page: 2 })),
  });
  renderWithProviders(<InventoryPage />, {
    route: '/vehicles?q=camry&status=active&in_stock=true&sort=price:asc&page=2',
  });

  await screen.findByRole('table', { name: /vehicles/i });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(lastQuery(fetchMock, '/api/vehicles')).toEqual({
    q: 'camry',
    status: 'active',
    in_stock: 'true',
    sort_by: 'price',
    order: 'asc',
    page: '2',
    page_size: '20',
  });
  expect(screen.getByRole('searchbox', { name: /search/i })).toHaveValue('camry');
  expect(screen.getByLabelText(/status/i)).toHaveValue('active');
  expect(screen.getByLabelText(/in stock only/i)).toBeChecked();
  expect(screen.getByLabelText(/sort/i)).toHaveValue('price:asc');
});

test('search is debounced and written to the URL with the other filters', async () => {
  const user = userEvent.setup();
  const fetchMock = routeFetch({
    'GET /api/vehicles': () => jsonResponse(page([VEHICLE], { total: 60 })),
  });
  renderWithProviders(
    <>
      <InventoryPage />
      <LocationDisplay />
    </>,
    { route: '/vehicles' },
  );
  await screen.findByRole('table', { name: /vehicles/i });
  fetchMock.mockClear();

  await user.type(screen.getByRole('searchbox', { name: /search/i }), 'civic');

  await waitFor(() => expect(location()).toBe('/vehicles?q=civic'));
  await waitFor(() => expect(lastQuery(fetchMock, '/api/vehicles').q).toBe('civic'));
  const searched = fetchMock.mock.calls.map(([url]) =>
    new URL(url, 'http://t').searchParams.get('q'),
  );
  expect(searched).toEqual(['civic']);

  await user.selectOptions(screen.getByLabelText(/status/i), 'discontinued');
  await user.click(screen.getByRole('button', { name: /next/i }));
  expect(location()).toBe('/vehicles?q=civic&status=discontinued&page=2');

  await user.click(screen.getByRole('button', { name: /clear filters/i }));
  expect(location()).toBe('/vehicles');
  expect(screen.getByRole('searchbox', { name: /search/i })).toHaveValue('');
});

test('history pages keep the page number in the URL', async () => {
  const fetchMock = routeFetch({
    'GET /api/purchases': () => jsonResponse(page([], { total: 0 })),
  });
  renderWithProviders(
    <>
      <PurchasesPage />
      <LocationDisplay />
    </>,
    { route: '/purchases?page=3' },
  );

  await waitFor(() => expect(lastQuery(fetchMock, '/api/purchases').page).toBe('3'));
});

test('the search box follows back and forward navigation', async () => {
  const user = userEvent.setup();
  routeFetch({ 'GET /api/vehicles': () => jsonResponse(page([VEHICLE])) });
  renderWithProviders(
    <>
      <InventoryPage />
      <LocationDisplay />
      <BackButton />
    </>,
    { route: '/vehicles' },
  );
  await screen.findByRole('table', { name: /vehicles/i });

  await user.selectOptions(screen.getByLabelText(/status/i), 'active');
  await user.click(screen.getByRole('link', { name: 'go to honda' }));
  expect(screen.getByRole('searchbox', { name: /search/i })).toHaveValue('honda');

  await user.click(screen.getByRole('button', { name: 'back' }));
  expect(location()).toBe('/vehicles?status=active');
  expect(screen.getByRole('searchbox', { name: /search/i })).toHaveValue('');
});

function BackButton() {
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => navigate(-1)}>back</button>
      <Link to="/vehicles?q=honda">go to honda</Link>
    </>
  );
}
