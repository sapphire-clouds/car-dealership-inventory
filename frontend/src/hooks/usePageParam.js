import { useSearchParams } from 'react-router-dom';

export function parsePage(raw) {
  const page = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/** Page number kept in `?page=` so history pages are linkable (FE-13). */
export function usePageParam() {
  const [params, setParams] = useSearchParams();
  const page = parsePage(params.get('page'));
  const setPage = (next) => setParams(next > 1 ? { page: String(next) } : {});
  return [page, setPage];
}
