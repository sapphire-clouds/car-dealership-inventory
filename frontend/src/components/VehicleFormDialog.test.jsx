import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import VehicleFormDialog from './VehicleFormDialog.jsx';
import { errorResponse, jsonResponse, mockFetch } from '../test/http.js';
import { VEHICLE, renderWithProviders } from '../test/render.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

async function fillNew(user) {
  await user.type(screen.getByLabelText(/^make/i), 'Honda');
  await user.type(screen.getByLabelText(/^model/i), 'Civic');
  await user.type(screen.getByLabelText(/^year/i), '2025');
  await user.type(screen.getByLabelText(/^price/i), '24,500');
  await user.type(screen.getByLabelText(/initial quantity/i), '3');
}

test('creates a vehicle with cents and closes with a toast', async () => {
  const user = userEvent.setup();
  const fetchMock = mockFetch(jsonResponse({ ...VEHICLE, id: 9 }, 201));
  const onClose = vi.fn();
  renderWithProviders(<VehicleFormDialog open onClose={onClose} />);

  expect(screen.getByRole('dialog', { name: /add vehicle/i })).toBeInTheDocument();
  await fillNew(user);
  await user.click(screen.getByRole('button', { name: /save/i }));

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('/api/vehicles');
  expect(JSON.parse(init.body)).toEqual({
    make: 'Honda',
    model: 'Civic',
    year: 2025,
    trim: '',
    color: '',
    price_cents: 2450000,
    quantity: 3,
  });
  expect(screen.getByText(/vehicle added/i)).toBeInTheDocument();
});

test('shows client-side errors on labelled fields without calling the API', async () => {
  const user = userEvent.setup();
  const fetchMock = mockFetch();
  renderWithProviders(<VehicleFormDialog open onClose={() => {}} />);

  await user.click(screen.getByRole('button', { name: /save/i }));

  const make = screen.getByLabelText(/^make/i);
  expect(make).toHaveAttribute('aria-invalid', 'true');
  expect(make).toHaveAccessibleDescription('Make is required');
  expect(screen.getByLabelText(/^price/i)).toHaveAccessibleDescription(/enter a price/i);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('shows server field errors and duplicate conflicts', async () => {
  const user = userEvent.setup();
  mockFetch(
    errorResponse(422, 'VALIDATION_ERROR', 'Request validation failed', {
      fields: { model: 'Model is not allowed' },
    }),
    errorResponse(409, 'DUPLICATE_VEHICLE', 'A vehicle with this identity already exists'),
  );
  const onClose = vi.fn();
  renderWithProviders(<VehicleFormDialog open onClose={onClose} />);
  await fillNew(user);

  await user.click(screen.getByRole('button', { name: /save/i }));
  expect(await screen.findByText('Model is not allowed')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /save/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/already exists/i);
  expect(onClose).not.toHaveBeenCalled();
});

test('edits an existing vehicle with its version and without quantity', async () => {
  const user = userEvent.setup();
  const fetchMock = mockFetch(jsonResponse({ ...VEHICLE, color: 'Red', version: 3 }));
  const onClose = vi.fn();
  renderWithProviders(<VehicleFormDialog open vehicle={VEHICLE} onClose={onClose} />);

  expect(screen.getByRole('dialog', { name: /edit vehicle/i })).toBeInTheDocument();
  expect(screen.getByLabelText(/^price/i)).toHaveValue('28999.00');
  expect(screen.queryByLabelText(/initial quantity/i)).not.toBeInTheDocument();
  await user.clear(screen.getByLabelText(/^color/i));
  await user.type(screen.getByLabelText(/^color/i), 'Red');
  await user.click(screen.getByRole('button', { name: /save/i }));

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('/api/vehicles/3');
  expect(init.method).toBe('PATCH');
  expect(init.headers['If-Match']).toBe('"2"');
  expect(JSON.parse(init.body)).not.toHaveProperty('quantity');
});

test('explains a stale version', async () => {
  const user = userEvent.setup();
  mockFetch(errorResponse(409, 'STALE_VERSION', 'Vehicle was modified by someone else'));
  renderWithProviders(<VehicleFormDialog open vehicle={VEHICLE} onClose={() => {}} />);

  await user.click(screen.getByRole('button', { name: /save/i }));

  expect(await screen.findByRole('alert')).toHaveTextContent(/changed by someone else/i);
});
