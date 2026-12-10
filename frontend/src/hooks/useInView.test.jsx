import { act, render, screen } from '@testing-library/react';
import { useInView } from './useInView.js';

function Probe() {
  const [ref, inView] = useInView();
  return <div ref={ref}>{inView ? 'visible' : 'hidden'}</div>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test('turns visible once the element nears the viewport, then stops observing', () => {
  let notify;
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    vi.fn(function IntersectionObserver(callback) {
      notify = callback;
      this.observe = observe;
      this.disconnect = disconnect;
    }),
  );

  render(<Probe />);
  expect(screen.getByText('hidden')).toBeInTheDocument();
  expect(observe).toHaveBeenCalledWith(screen.getByText('hidden'));

  act(() => notify([{ isIntersecting: false }]));
  expect(screen.getByText('hidden')).toBeInTheDocument();

  act(() => notify([{ isIntersecting: true }]));
  expect(screen.getByText('visible')).toBeInTheDocument();
  expect(disconnect).toHaveBeenCalled();
});

test('treats the element as visible when IntersectionObserver is unavailable', () => {
  vi.stubGlobal('IntersectionObserver', undefined);

  render(<Probe />);

  expect(screen.getByText('visible')).toBeInTheDocument();
});
