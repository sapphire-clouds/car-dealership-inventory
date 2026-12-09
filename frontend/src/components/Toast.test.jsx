import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider, useToast } from './Toast.jsx';

function Trigger() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.success('Vehicle saved')}>ok</button>
      <button onClick={() => toast.error('Out of stock')}>fail</button>
    </>
  );
}

afterEach(() => {
  vi.useRealTimers();
});

test('announces success and error toasts and dismisses them', async () => {
  render(
    <ToastProvider>
      <Trigger />
    </ToastProvider>,
  );

  await userEvent.click(screen.getByRole('button', { name: 'ok' }));
  await userEvent.click(screen.getByRole('button', { name: 'fail' }));

  const region = screen.getByRole('region', { name: /notifications/i });
  expect(region).toHaveAttribute('aria-live', 'polite');
  expect(screen.getByText('Vehicle saved').closest('li')).toHaveAttribute('data-kind', 'success');
  expect(screen.getByText('Out of stock').closest('li')).toHaveAttribute('data-kind', 'error');

  await userEvent.click(screen.getAllByRole('button', { name: /dismiss/i })[0]);
  expect(screen.queryByText('Vehicle saved')).not.toBeInTheDocument();
});

test('toasts disappear on their own', () => {
  vi.useFakeTimers();
  render(
    <ToastProvider>
      <Trigger />
    </ToastProvider>,
  );

  act(() => screen.getByRole('button', { name: 'ok' }).click());
  expect(screen.getByText('Vehicle saved')).toBeInTheDocument();

  act(() => vi.advanceTimersByTime(6000));
  expect(screen.queryByText('Vehicle saved')).not.toBeInTheDocument();
});

test('useToast outside a provider fails loudly', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(() => render(<Trigger />)).toThrow(/ToastProvider/);
});
