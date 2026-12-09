// Small helpers for building fetch responses in tests.
export function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

export function errorResponse(status, code, message = 'Something went wrong', details = {}) {
  return jsonResponse({ error: { code, message, details } }, status);
}

export function page(items, overrides = {}) {
  return { items, total: items.length, page: 1, page_size: 20, ...overrides };
}

export function mockFetch(...responses) {
  const fn = vi.fn();
  for (const response of responses) fn.mockResolvedValueOnce(response);
  vi.stubGlobal('fetch', fn);
  return fn;
}

/**
 * Stub fetch with handlers keyed by "METHOD /path" (query string ignored).
 * A handler is a Response factory receiving (url, init); unmatched calls fail the test.
 */
export function routeFetch(handlers) {
  const fn = vi.fn(async (url, init = {}) => {
    const method = init.method ?? 'GET';
    const path = new URL(url, 'http://test').pathname;
    const handler = handlers[`${method} ${path}`];
    if (!handler) throw new Error(`Unexpected request: ${method} ${url}`);
    return handler(url, init);
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

export function lastQuery(fetchMock, path) {
  const calls = fetchMock.mock.calls.filter(([url]) => url.split('?')[0] === path);
  const [url] = calls[calls.length - 1];
  return Object.fromEntries(new URL(url, 'http://test').searchParams);
}
