import { useFetch } from './useFetch.js';
import { TAGS } from './tags.js';

const OPTIONS = { tags: [TAGS.vehicles] };

export function useVehicles(filters) {
  return useFetch('/api/vehicles', filters, OPTIONS);
}
