import { useFetch } from './useFetch.js';
import { TAGS } from './tags.js';

const OPTIONS = { tags: [TAGS.restocks] };

export function useRestocks(filters) {
  return useFetch('/api/restocks', filters, OPTIONS);
}
