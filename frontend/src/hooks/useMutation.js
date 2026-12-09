import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { invalidate } from './queryBus.js';

/**
 * Wrap a write call. Returns `{ mutate, loading, error, reset }`.
 * On success, every query tagged with one of `invalidates` refetches.
 * `mutate` resolves with the result or rejects with the (typed) error.
 */
export function useMutation(fn, { invalidates = [] } = {}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const fnRef = useRef(fn);
  const invalidatesKey = invalidates.join('|');

  useLayoutEffect(() => {
    fnRef.current = fn;
  });

  const mutate = useCallback(
    async (...args) => {
      setLoading(true);
      setError(null);
      try {
        const result = await fnRef.current(...args);
        if (invalidatesKey) invalidate(invalidatesKey.split('|'));
        return result;
      } catch (err) {
        setError(err);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [invalidatesKey],
  );

  const reset = useCallback(() => setError(null), []);

  return { mutate, loading, error, reset };
}
