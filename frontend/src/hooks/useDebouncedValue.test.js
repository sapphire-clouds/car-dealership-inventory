import { act, renderHook } from '@testing-library/react';
import { useDebouncedValue } from './useDebouncedValue.js';

afterEach(() => {
  vi.useRealTimers();
});

test('only settles after the value stops changing for the delay', () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 300), {
    initialProps: { value: 'c' },
  });
  expect(result.current).toBe('c');

  rerender({ value: 'ca' });
  act(() => vi.advanceTimersByTime(200));
  rerender({ value: 'cam' });
  act(() => vi.advanceTimersByTime(200));
  expect(result.current).toBe('c');

  act(() => vi.advanceTimersByTime(100));
  expect(result.current).toBe('cam');
});
