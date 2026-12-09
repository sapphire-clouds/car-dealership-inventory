import { act, renderHook, waitFor } from '@testing-library/react';
import { useFetch } from './useFetch.js';
import { invalidate } from './queryBus.js';
import { errorResponse, jsonResponse, mockFetch } from '../test/http.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('starts loading, then exposes data', async () => {
  mockFetch(jsonResponse({ status: 'ok' }));

  const { result } = renderHook(() => useFetch('/api/health'));

  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.data).toEqual({ status: 'ok' });
  expect(result.current.error).toBeNull();
});

test('exposes errors and recovers on refetch', async () => {
  mockFetch(errorResponse(503, 'SERVICE_UNAVAILABLE', 'Database unavailable'), jsonResponse([1]));

  const { result } = renderHook(() => useFetch('/api/thing'));

  await waitFor(() => expect(result.current.error?.code).toBe('SERVICE_UNAVAILABLE'));
  expect(result.current.data).toBeNull();

  act(() => result.current.refetch());

  await waitFor(() => expect(result.current.data).toEqual([1]));
  expect(result.current.error).toBeNull();
});

test('passes params as a query string', async () => {
  const fetchMock = mockFetch(jsonResponse([]));

  renderHook(() => useFetch('/api/vehicles', { make: 'Ford', page: 2 }));

  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  expect(fetchMock.mock.calls[0][0]).toBe('/api/vehicles?make=Ford&page=2');
});

test('aborts the in-flight request on unmount', async () => {
  const fetchMock = vi.fn(() => new Promise(() => {}));
  vi.stubGlobal('fetch', fetchMock);

  const { unmount } = renderHook(() => useFetch('/api/slow'));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const { signal } = fetchMock.mock.calls[0][1];

  unmount();

  expect(signal.aborted).toBe(true);
});

test('aborts the previous request when params change and ignores its result', async () => {
  let resolveFirst;
  const fetchMock = vi
    .fn()
    .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
    .mockResolvedValueOnce(jsonResponse({ page: 2 }));
  vi.stubGlobal('fetch', fetchMock);

  const { result, rerender } = renderHook(({ page }) => useFetch('/api/list', { page }), {
    initialProps: { page: 1 },
  });
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

  rerender({ page: 2 });
  await waitFor(() => expect(result.current.data).toEqual({ page: 2 }));
  expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);

  await act(async () => resolveFirst(jsonResponse({ page: 1 })));
  expect(result.current.data).toEqual({ page: 2 });
});

test('refetches when one of its tags is invalidated', async () => {
  const fetchMock = mockFetch(jsonResponse({ n: 1 }), jsonResponse({ n: 2 }));

  const { result } = renderHook(() => useFetch('/api/vehicles', {}, { tags: ['vehicles'] }));
  await waitFor(() => expect(result.current.data).toEqual({ n: 1 }));

  act(() => invalidate(['purchases']));
  expect(fetchMock).toHaveBeenCalledTimes(1);

  act(() => invalidate(['vehicles']));
  await waitFor(() => expect(result.current.data).toEqual({ n: 2 }));
});

test('does nothing while disabled', () => {
  const fetchMock = mockFetch(jsonResponse({}));

  const { result } = renderHook(() => useFetch('/api/x', {}, { enabled: false }));

  expect(fetchMock).not.toHaveBeenCalled();
  expect(result.current.loading).toBe(false);
});
