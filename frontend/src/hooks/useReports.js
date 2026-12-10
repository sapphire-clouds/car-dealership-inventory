import { useFetch } from './useFetch.js';
import { TAGS } from './tags.js';

const SALES = { tags: [TAGS.sales] };
const STOCK = { tags: [TAGS.summary] };

/** Units and revenue per UTC day between two YYYY-MM-DD dates, both inclusive. */
export function useSalesByDay({ from, to }) {
  return useFetch('/api/reports/sales', { group_by: 'day', from, to: `${to}T23:59:59Z` }, SALES);
}

export function useInventoryByMake() {
  return useFetch('/api/reports/inventory-by-make', undefined, STOCK);
}
