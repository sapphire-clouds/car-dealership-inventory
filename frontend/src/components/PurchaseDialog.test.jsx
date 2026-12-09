import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PurchaseDialog from './PurchaseDialog.jsx';
import { errorResponse, jsonResponse, mockFetch } from '../test/http.js';
import { VEHICLE, renderWithProviders } from '../test/render.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

async function fill(user, quantity = '2') {
  await user.type(screen.getByLabelText(/customer name/i), 'Ada Lovelace');
  await user.type(screen.getByLabelText(/email/i), 'ada@example.com');
  await user.clear(screen.getByLabelText(/quantity/i));
  await user.type(screen.getByLabelText(/quantity/i), quantity);
}

test('shows the vehicle, a live total and records the purchase with an idempotency key', async () => {
  const user = userEvent.setup();
  const fetchMock = mockFetch(jsonResponse({ id: 1, total_cents: 5799800 }, 201));
  const onClose = vi.fn();
  renderWithProviders(<PurchaseDialog open vehicle={VEHICLE} onClose={onClose} />);

  expect(screen.getByRole('dialog', { name: /record purchase/i })).toHaveTextContent(
    '2024 Toyota Camry XLE',
  );
  expect(screen.getByText('4 in stock')).toBeInTheDocument();
  await fill(user);
  expect(screen.getByTestId('purchase-total')).toHaveTextContent('$57,998.00');

  await user.click(screen.getByRole('button', { name: /confirm purchase/i }));

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('/api/purchases');
  expect(JSON.parse(init.body)).toEqual({
    vehicle_id: 3,
    customer_name: 'Ada Lovelace',
    customer_email: 'ada@example.com',
    quantity: 2,
  });
  expect(init.headers['Idempotency-Key']).toMatch(/.{8,}/);
  expect(screen.getByText(/purchase recorded/i)).toBeInTheDocument();
});

test('blocks quantities above stock before calling the API', async () => {
  const user = userEvent.setup();
  const fetchMock = mockFetch();
  renderWithProviders(<PurchaseDialog open vehicle={VEHICLE} onClose={() => {}} />);

  await fill(user, '5');
  await user.click(screen.getByRole('button', { name: /confirm purchase/i }));

  expect(screen.getByLabelText(/quantity/i)).toHaveAccessibleDescription('Only 4 in stock');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('retries reuse the same idempotency key and show the server error', async () => {
  const user = userEvent.setup();
  const fetchMock = mockFetch(
    errorResponse(503, 'SERVICE_UNAVAILABLE', 'Database unavailable'),
    errorResponse(409, 'INSUFFICIENT_STOCK', 'Only 1 unit(s) in stock'),
  );
  renderWithProviders(<PurchaseDialog open vehicle={VEHICLE} onClose={() => {}} />);
  await fill(user);

  await user.click(screen.getByRole('button', { name: /confirm purchase/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
  await user.click(screen.getByRole('button', { name: /confirm purchase/i }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Only 1 unit(s)'));

  const keys = fetchMock.mock.calls.map(([, init]) => init.headers['Idempotency-Key']);
  expect(keys[0]).toBe(keys[1]);
});

test('cannot purchase when the vehicle is out of stock', () => {
  renderWithProviders(
    <PurchaseDialog open vehicle={{ ...VEHICLE, quantity: 0 }} onClose={() => {}} />,
  );

  expect(screen.getByRole('button', { name: /confirm purchase/i })).toBeDisabled();
  expect(screen.getByText(/out of stock/i)).toBeInTheDocument();
});
