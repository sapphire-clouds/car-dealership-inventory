import { useFetch } from './useFetch.js';
import { TAGS } from './tags.js';

const OPTIONS = { tags: [TAGS.lowStock] };

export function useLowStock(threshold) {
  return useFetch('/api/reports/low-stock', { threshold }, OPTIONS);
}
