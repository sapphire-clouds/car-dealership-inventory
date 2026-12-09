import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ToastProvider } from '../components/Toast.jsx';

export function renderWithProviders(ui, { route = '/' } = {}) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

export const VEHICLE = {
  id: 3,
  make: 'Toyota',
  model: 'Camry',
  year: 2024,
  trim: 'XLE',
  color: 'Silver',
  price_cents: 2899900,
  quantity: 4,
  status: 'active',
  version: 2,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};

/** Renders the current URL search string so tests can assert URL-synced state. */
export function LocationDisplay() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}
