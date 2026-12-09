import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RestockDialog from './RestockDialog.jsx';
import { errorResponse, jsonResponse, mockFetch } from '../test/http.js';
import { VEHICLE, renderWithProviders } from '../test/render.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('records a restock in cents with an idempotency key', async () => {
  const user = userEvent.setup();
  const fetchMock = mockFetch(jsonResponse({ id: 8 }, 201));
  const onClose = vi.fn();
  renderWithProviders(<RestockDialog open vehicle={VEHICLE} onClose={onClose} />);

  expect(screen.getByRole('dialog', { name: /restock/i })).toHaveTextContent(
    '2024 Toyota Camry XLE',
  );
  await user.type(screen.getByLabelText(/quantity/i), '5');
  await user.type(screen.getByLabelText(/unit cost/i), '24500');
  await user.type(screen.getByLabelText(/supplier/i), 'Toyota NA');
  await user.click(screen.getByRole('button', { name: /confirm restock/i }));

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('/api/restocks');
  expect(JSON.parse(init.body)).toEqual({
    vehicle_id: 3,
    quantity: 5,
    unit_cost_cents: 2450000,
    supplier: 'Toyota NA',
  });
  expect(init.headers['Idempotency-Key']).toBeTruthy();
  expect(screen.getByText(/restock recorded/i)).toBeInTheDocument();
});

test('shows validation and server errors', async () => {
  const user = userEvent.setup();
  mockFetch(errorResponse(404, 'NOT_FOUND', 'Vehicle 3 not found'));
  renderWithProviders(<RestockDialog open vehicle={VEHICLE} onClose={() => {}} />);

  await user.click(screen.getByRole('button', { name: /confirm restock/i }));
  expect(screen.getByLabelText(/supplier/i)).toHaveAccessibleDescription('Supplier is required');

  await user.type(screen.getByLabelText(/quantity/i), '1');
  await user.type(screen.getByLabelText(/unit cost/i), '1');
  await user.type(screen.getByLabelText(/supplier/i), 'X');
  await user.click(screen.getByRole('button', { name: /confirm restock/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Vehicle 3 not found');
});
