import { ApiError, api, request } from './client.js';
import { errorResponse, jsonResponse, mockFetch, page } from '../test/http.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('request', () => {
  it('calls the API with JSON headers and returns parsed JSON', async () => {
    const fetchMock = mockFetch(jsonResponse({ status: 'ok' }));

    await expect(request('/api/health')).resolves.toEqual({ status: 'ok' });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/health');
    expect(init.method).toBe('GET');
    expect(init.headers.Accept).toBe('application/json');
  });

  it('builds a query string and skips empty params', async () => {
    const fetchMock = mockFetch(jsonResponse(page([])));

    await request('/api/vehicles', { params: { make: 'Toyota', q: '', page: 2, status: null } });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/vehicles?make=Toyota&page=2');
  });

  it('sends a JSON body for writes', async () => {
    const fetchMock = mockFetch(jsonResponse({ id: 1 }, 201));

    await request('/api/vehicles', { method: 'POST', body: { make: 'Honda' } });

    const init = fetchMock.mock.calls[0][1];
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.body).toBe('{"make":"Honda"}');
  });

  it('returns null for 204 No Content', async () => {
    mockFetch(new Response(null, { status: 204 }));

    await expect(request('/api/vehicles/1', { method: 'DELETE' })).resolves.toBeNull();
  });

  it('throws a typed ApiError from the standard error format', async () => {
    mockFetch(
      errorResponse(409, 'INSUFFICIENT_STOCK', 'Only 2 unit(s) in stock', { available: 2 }),
    );

    const error = await request('/api/purchases', { method: 'POST', body: {} }).catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(409);
    expect(error.code).toBe('INSUFFICIENT_STOCK');
    expect(error.message).toBe('Only 2 unit(s) in stock');
    expect(error.details).toEqual({ available: 2 });
  });

  it('exposes field errors from validation failures', async () => {
    mockFetch(
      errorResponse(422, 'VALIDATION_ERROR', 'Request validation failed', {
        fields: { price_cents: 'Input should be greater than 0' },
      }),
    );

    const error = await request('/api/vehicles', { method: 'POST', body: {} }).catch((e) => e);

    expect(error.fieldErrors).toEqual({ price_cents: 'Input should be greater than 0' });
  });

  it('wraps non-JSON error bodies', async () => {
    mockFetch(new Response('Bad gateway', { status: 502 }));

    const error = await request('/api/health').catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('HTTP_502');
  });

  it('turns network failures into NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    const error = await request('/api/health').catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('NETWORK_ERROR');
    expect(error.status).toBe(0);
  });

  it('rethrows aborts untouched', async () => {
    const abort = new DOMException('Aborted', 'AbortError');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abort));

    await expect(request('/api/health')).rejects.toBe(abort);
  });
});

describe('api', () => {
  it('sends Idempotency-Key with purchases and restocks', async () => {
    const fetchMock = mockFetch(jsonResponse({ id: 1 }, 201), jsonResponse({ id: 2 }, 201));

    await api.purchases.create({ vehicle_id: 1 }, { idempotencyKey: 'k-1' });
    await api.restocks.create({ vehicle_id: 1 }, { idempotencyKey: 'k-2' });

    expect(fetchMock.mock.calls[0][1].headers['Idempotency-Key']).toBe('k-1');
    expect(fetchMock.mock.calls[1][1].headers['Idempotency-Key']).toBe('k-2');
  });

  it('sends If-Match with vehicle updates', async () => {
    const fetchMock = mockFetch(jsonResponse({ id: 3, version: 5 }));

    await api.vehicles.update(3, { price_cents: 100 }, 4);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/vehicles/3');
    expect(init.method).toBe('PATCH');
    expect(init.headers['If-Match']).toBe('"4"');
  });

  it.each([
    ['vehicles.list', () => api.vehicles.list({ make: 'Ford' }), '/api/vehicles?make=Ford'],
    ['vehicles.get', () => api.vehicles.get(7), '/api/vehicles/7'],
    [
      'vehicles.movements',
      () => api.vehicles.movements(7, { page: 2 }),
      '/api/vehicles/7/movements?page=2',
    ],
    ['purchases.list', () => api.purchases.list({ vehicle_id: 7 }), '/api/purchases?vehicle_id=7'],
    ['restocks.list', () => api.restocks.list(), '/api/restocks'],
    ['reports.summary', () => api.reports.summary(), '/api/reports/summary'],
    ['reports.lowStock', () => api.reports.lowStock(3), '/api/reports/low-stock?threshold=3'],
    [
      'reports.sales',
      () => api.reports.sales({ group_by: 'make' }),
      '/api/reports/sales?group_by=make',
    ],
  ])('%s calls the right URL', async (_name, call, url) => {
    const fetchMock = mockFetch(jsonResponse({}));

    await call();

    expect(fetchMock.mock.calls[0][0]).toBe(url);
  });

  it('creates, discontinues and adjusts vehicles with the right methods', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ id: 1 }, 201),
      new Response(null, { status: 204 }),
      jsonResponse({ id: 9 }, 201),
    );

    await api.vehicles.create({ make: 'Kia' });
    await api.vehicles.remove(1);
    await api.vehicles.adjust(1, { delta: -1, reason: 'Damage' });

    expect(fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`)).toEqual([
      'POST /api/vehicles',
      'DELETE /api/vehicles/1',
      'POST /api/vehicles/1/adjust',
    ]);
  });
});
