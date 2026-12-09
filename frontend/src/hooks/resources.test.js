import { act, renderHook, waitFor } from '@testing-library/react';
import { useVehicles } from './useVehicles.js';
import { usePurchases } from './usePurchases.js';
import { useRestocks } from './useRestocks.js';
import { useSummary } from './useSummary.js';
import { useLowStock } from './useLowStock.js';
import {
  useCreatePurchase,
  useCreateRestock,
  useCreateVehicle,
  useDiscontinueVehicle,
  useUpdateVehicle,
} from './useInventoryMutations.js';
import { jsonResponse, page } from '../test/http.js';

let fetchMock;

beforeEach(() => {
  fetchMock = vi.fn(async () => jsonResponse(page([])));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const urls = () => fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`);

test.each([
  [
    'useVehicles',
    () => useVehicles({ make: 'Ford', page: 2 }),
    'GET /api/vehicles?make=Ford&page=2',
  ],
  ['usePurchases', () => usePurchases({ vehicle_id: 4 }), 'GET /api/purchases?vehicle_id=4'],
  ['useRestocks', () => useRestocks({ page: 3 }), 'GET /api/restocks?page=3'],
  ['useSummary', () => useSummary(), 'GET /api/reports/summary'],
  ['useLowStock', () => useLowStock(2), 'GET /api/reports/low-stock?threshold=2'],
])('%s fetches the right endpoint', async (_name, hook, expected) => {
  const { result } = renderHook(hook);

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(urls()).toEqual([expected]);
});

test('a purchase refreshes vehicles, purchases, summary and low stock', async () => {
  const { result } = renderHook(() => ({
    vehicles: useVehicles({}),
    purchases: usePurchases({}),
    summary: useSummary(),
    lowStock: useLowStock(2),
    restocks: useRestocks({}),
    purchase: useCreatePurchase(),
  }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));
  fetchMock.mockClear();

  await act(() => result.current.purchase.mutate({ vehicle_id: 1 }, 'key-1'));

  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));
  expect(urls()).toContain('POST /api/purchases');
  expect(urls()).not.toContain('GET /api/restocks');
  expect(fetchMock.mock.calls[0][1].headers['Idempotency-Key']).toBe('key-1');
});

test('vehicle mutations call the API and refresh vehicle queries', async () => {
  const { result } = renderHook(() => ({
    vehicles: useVehicles({}),
    create: useCreateVehicle(),
    update: useUpdateVehicle(),
    discontinue: useDiscontinueVehicle(),
    restock: useCreateRestock(),
  }));
  await waitFor(() => expect(result.current.vehicles.loading).toBe(false));
  fetchMock.mockClear();

  await act(() => result.current.create.mutate({ make: 'Kia' }));
  await act(() => result.current.update.mutate({ id: 3, version: 2, data: { color: 'Red' } }));
  await act(() => result.current.discontinue.mutate(3));
  await act(() => result.current.restock.mutate({ vehicle_id: 3 }, 'r-1'));

  await waitFor(() => expect(urls().filter((u) => u === 'GET /api/vehicles')).toHaveLength(4));
  expect(urls()).toEqual(
    expect.arrayContaining([
      'POST /api/vehicles',
      'PATCH /api/vehicles/3',
      'DELETE /api/vehicles/3',
      'POST /api/restocks',
    ]),
  );
});
