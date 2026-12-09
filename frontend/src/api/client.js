// The single place that talks HTTP (SRS 7.1). Components and hooks never call fetch directly.
const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor({ status, code, message, details = {} }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Field-level messages from a VALIDATION_ERROR, keyed by field name. */
  get fieldErrors() {
    return this.details?.fields ?? {};
  }
}

function buildQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined || value === null || value === '') continue;
    search.append(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

async function parseError(response) {
  try {
    const body = await response.json();
    if (body?.error?.code) {
      return new ApiError({ status: response.status, ...body.error });
    }
  } catch {
    // fall through to a generic error
  }
  return new ApiError({
    status: response.status,
    code: `HTTP_${response.status}`,
    message: response.statusText || `Request failed with status ${response.status}`,
  });
}

export async function request(path, { method = 'GET', params, body, headers, signal } = {}) {
  const init = {
    method,
    signal,
    headers: { Accept: 'application/json', ...headers },
  };
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}${buildQuery(params)}`, init);
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Cannot reach the server. Check your connection and try again.',
    });
  }

  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return null;
  return response.json();
}

const idempotencyHeaders = (key) => (key ? { 'Idempotency-Key': key } : {});

export const api = {
  vehicles: {
    list: (params, opts) => request('/api/vehicles', { params, ...opts }),
    get: (id, opts) => request(`/api/vehicles/${id}`, opts),
    create: (data) => request('/api/vehicles', { method: 'POST', body: data }),
    update: (id, data, version) =>
      request(`/api/vehicles/${id}`, {
        method: 'PATCH',
        body: data,
        headers: { 'If-Match': `"${version}"` },
      }),
    remove: (id) => request(`/api/vehicles/${id}`, { method: 'DELETE' }),
    movements: (id, params, opts) => request(`/api/vehicles/${id}/movements`, { params, ...opts }),
    adjust: (id, data) => request(`/api/vehicles/${id}/adjust`, { method: 'POST', body: data }),
  },
  purchases: {
    list: (params, opts) => request('/api/purchases', { params, ...opts }),
    create: (data, { idempotencyKey } = {}) =>
      request('/api/purchases', {
        method: 'POST',
        body: data,
        headers: idempotencyHeaders(idempotencyKey),
      }),
  },
  restocks: {
    list: (params, opts) => request('/api/restocks', { params, ...opts }),
    create: (data, { idempotencyKey } = {}) =>
      request('/api/restocks', {
        method: 'POST',
        body: data,
        headers: idempotencyHeaders(idempotencyKey),
      }),
  },
  reports: {
    summary: (opts) => request('/api/reports/summary', opts),
    lowStock: (threshold, opts) =>
      request('/api/reports/low-stock', { params: { threshold }, ...opts }),
    sales: (params, opts) => request('/api/reports/sales', { params, ...opts }),
    inventoryByMake: (opts) => request('/api/reports/inventory-by-make', opts),
  },
};
