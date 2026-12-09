import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Pagination from './Pagination.jsx';

test('shows the current page and moves between pages', async () => {
  const onPageChange = vi.fn();

  render(<Pagination page={2} pageSize={20} total={45} onPageChange={onPageChange} />);

  expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
  expect(screen.getByText('45 results')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /previous/i }));
  await userEvent.click(screen.getByRole('button', { name: /next/i }));
  expect(onPageChange.mock.calls).toEqual([[1], [3]]);
});

test('disables buttons at the edges', () => {
  render(<Pagination page={1} pageSize={20} total={15} onPageChange={() => {}} />);

  expect(screen.getByRole('button', { name: /previous/i })).toBeDisabled();
  expect(screen.getByRole('button', { name: /next/i })).toBeDisabled();
});

test('renders nothing without results', () => {
  const { container } = render(
    <Pagination page={1} pageSize={20} total={0} onPageChange={() => {}} />,
  );

  expect(container).toBeEmptyDOMElement();
});
