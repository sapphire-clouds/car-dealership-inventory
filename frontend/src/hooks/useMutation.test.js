import { act, renderHook } from '@testing-library/react';
import { useMutation } from './useMutation.js';
import { subscribe } from './queryBus.js';
import { ApiError } from '../api/client.js';

test('runs the mutation, tracks loading and invalidates tags on success', async () => {
  const listener = vi.fn();
  const unsubscribe = subscribe(['vehicles'], listener);
  let resolve;
  const fn = vi.fn(() => new Promise((r) => (resolve = r)));

  const { result } = renderHook(() => useMutation(fn, { invalidates: ['vehicles'] }));

  let pending;
  act(() => {
    pending = result.current.mutate({ id: 1 });
  });
  expect(result.current.loading).toBe(true);
  expect(fn).toHaveBeenCalledWith({ id: 1 });

  await act(async () => {
    resolve({ ok: true });
    await pending;
  });

  await expect(pending).resolves.toEqual({ ok: true });
  expect(result.current.loading).toBe(false);
  expect(result.current.error).toBeNull();
  expect(listener).toHaveBeenCalledTimes(1);
  unsubscribe();
});

test('captures the error, rethrows it and does not invalidate', async () => {
  const listener = vi.fn();
  const unsubscribe = subscribe(['vehicles'], listener);
  const failure = new ApiError({ status: 409, code: 'INSUFFICIENT_STOCK', message: 'No stock' });
  const fn = vi.fn().mockRejectedValue(failure);

  const { result } = renderHook(() => useMutation(fn, { invalidates: ['vehicles'] }));

  await act(async () => {
    await expect(result.current.mutate()).rejects.toBe(failure);
  });

  expect(result.current.error).toBe(failure);
  expect(listener).not.toHaveBeenCalled();

  act(() => result.current.reset());
  expect(result.current.error).toBeNull();
  unsubscribe();
});
