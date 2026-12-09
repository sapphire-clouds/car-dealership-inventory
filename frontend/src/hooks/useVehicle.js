import { useFetch } from './useFetch.js';
import { TAGS } from './tags.js';

const VEHICLE = { tags: [TAGS.vehicles] };
const MOVEMENTS = { tags: [TAGS.movements] };

export function useVehicle(id) {
  return useFetch(`/api/vehicles/${id}`, undefined, VEHICLE);
}

/** Stock ledger for one vehicle, newest first (FE-15). */
export function useMovements(id, params) {
  return useFetch(`/api/vehicles/${id}/movements`, params, MOVEMENTS);
}
