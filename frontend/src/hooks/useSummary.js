import { useFetch } from './useFetch.js';
import { TAGS } from './tags.js';

const OPTIONS = { tags: [TAGS.summary] };

export function useSummary() {
  return useFetch('/api/reports/summary', undefined, OPTIONS);
}
