import { useCallback, useEffect, useState } from 'react';
import { request } from '../api/client.js';
import { subscribe } from './queryBus.js';

const NO_TAGS = [];

/**
 * Fetch JSON from the API.
 *
 * Returns `{ data, loading, error, refetch }`. The in-flight request is aborted on
 * unmount and whenever `path` or `params` change, so a slow stale response can never
 * overwrite a newer one. Previous data stays visible while a refetch is in flight.
 * Queries refetch when one of their `tags` is invalidated.
 */
export function useFetch(path, params, { tags = NO_TAGS, enabled = true } = {}) {
  const paramsKey = JSON.stringify(params ?? {});
  const tagsKey = tags.join('|');
  const [generation, setGeneration] = useState(0);
  const [result, setResult] = useState({ key: null, data: null, error: null });
  const requestKey = `${path}?${paramsKey}#${generation}`;

  const refetch = useCallback(() => setGeneration((n) => n + 1), []);

  useEffect(() => {
    if (!tagsKey) return undefined;
    return subscribe(tagsKey.split('|'), refetch);
  }, [tagsKey, refetch]);

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    request(path, { params: JSON.parse(paramsKey), signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, data, error: null });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, data: null, error });
      });
    return () => controller.abort();
  }, [path, paramsKey, enabled, requestKey]);

  const settled = result.key === requestKey;
  return {
    data: result.data,
    error: settled ? result.error : null,
    loading: enabled && !settled,
    refetch,
  };
}
