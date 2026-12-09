import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AsyncState from './AsyncState.jsx';
import { ApiError } from '../api/client.js';

test('shows a loading status', () => {
  render(<AsyncState loading>content</AsyncState>);

  expect(screen.getByRole('status')).toHaveTextContent(/loading/i);
  expect(screen.queryByText('content')).not.toBeInTheDocument();
});

test('shows the error with a retry button', async () => {
  const onRetry = vi.fn();
  const error = new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE', message: 'DB down' });

  render(
    <AsyncState error={error} onRetry={onRetry}>
      content
    </AsyncState>,
  );

  expect(screen.getByRole('alert')).toHaveTextContent('DB down');
  await userEvent.click(screen.getByRole('button', { name: /retry/i }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test('shows the empty message', () => {
  render(
    <AsyncState empty emptyMessage="No vehicles yet">
      content
    </AsyncState>,
  );

  expect(screen.getByText('No vehicles yet')).toBeInTheDocument();
  expect(screen.queryByText('content')).not.toBeInTheDocument();
});

test('renders children when ready', () => {
  render(<AsyncState>content</AsyncState>);

  expect(screen.getByText('content')).toBeInTheDocument();
});
