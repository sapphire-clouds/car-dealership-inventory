import { useFetch } from './useFetch.js';
import { TAGS } from './tags.js';

const OPTIONS = { tags: [TAGS.purchases] };

export function usePurchases(filters) {
  return useFetch('/api/purchases', filters, OPTIONS);
}
