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
