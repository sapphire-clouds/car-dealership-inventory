import { api } from '../api/client.js';
import { useMutation } from './useMutation.js';
import { TAGS } from './tags.js';

// Anything that changes stock refreshes every view that shows stock or money.
const STOCK_VIEWS = [TAGS.vehicles, TAGS.summary, TAGS.lowStock, TAGS.movements, TAGS.sales];

export function useCreateVehicle() {
  return useMutation((data) => api.vehicles.create(data), {
    invalidates: [TAGS.vehicles, TAGS.summary, TAGS.lowStock, TAGS.movements],
  });
}

export function useUpdateVehicle() {
  return useMutation(({ id, version, data }) => api.vehicles.update(id, data, version), {
    invalidates: [TAGS.vehicles, TAGS.summary, TAGS.lowStock],
  });
}

export function useDiscontinueVehicle() {
  return useMutation((id) => api.vehicles.remove(id), {
    invalidates: [TAGS.vehicles, TAGS.summary, TAGS.lowStock],
  });
}

export function useCreatePurchase() {
  return useMutation((data, idempotencyKey) => api.purchases.create(data, { idempotencyKey }), {
    invalidates: [...STOCK_VIEWS, TAGS.purchases],
  });
}

export function useCreateRestock() {
  return useMutation((data, idempotencyKey) => api.restocks.create(data, { idempotencyKey }), {
    invalidates: [...STOCK_VIEWS, TAGS.restocks],
  });
}

export function useAdjustStock() {
  return useMutation(({ id, data }) => api.vehicles.adjust(id, data), {
    invalidates: STOCK_VIEWS,
  });
}
