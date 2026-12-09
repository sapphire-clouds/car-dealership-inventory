import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import Modal from './Modal.jsx';

function Harness({ onClose = () => {} }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <Modal
        open={open}
        title="Record purchase"
        onClose={() => {
          onClose();
          setOpen(false);
        }}
      >
        <label>
          Name <input />
        </label>
        <button>Save</button>
      </Modal>
    </>
  );
}

test('is a labelled modal dialog that focuses its first field', async () => {
  render(<Harness />);

  await userEvent.click(screen.getByRole('button', { name: 'Open' }));

  const dialog = screen.getByRole('dialog', { name: 'Record purchase' });
  expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(screen.getByLabelText('Name')).toHaveFocus();
});

test('closes on Escape and returns focus to the opener', async () => {
  const onClose = vi.fn();
  render(<Harness onClose={onClose} />);
  const opener = screen.getByRole('button', { name: 'Open' });

  await userEvent.click(opener);
  await userEvent.keyboard('{Escape}');

  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
});

test('keeps Tab focus inside the dialog', async () => {
  render(<Harness />);
  await userEvent.click(screen.getByRole('button', { name: 'Open' }));

  await userEvent.tab(); // Save
  await userEvent.tab(); // Close
  await userEvent.tab(); // wraps to the input

  expect(screen.getByLabelText('Name')).toHaveFocus();

  await userEvent.tab({ shift: true });
  expect(screen.getByRole('button', { name: /close/i })).toHaveFocus();
});

test('closes from the close button and the backdrop', async () => {
  const onClose = vi.fn();
  render(<Harness onClose={onClose} />);

  await userEvent.click(screen.getByRole('button', { name: 'Open' }));
  await userEvent.click(screen.getByRole('button', { name: /close/i }));
  await userEvent.click(screen.getByRole('button', { name: 'Open' }));
  await userEvent.click(screen.getByTestId('modal-backdrop'));

  expect(onClose).toHaveBeenCalledTimes(2);
});
