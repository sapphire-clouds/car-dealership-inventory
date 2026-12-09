import Modal from './Modal.jsx';
import { Button } from './Button.jsx';

export default function ConfirmDialog({
  open,
  title,
  confirmLabel,
  loading,
  onConfirm,
  onClose,
  children,
}) {
  return (
    <Modal open={open} title={title} onClose={onClose}>
      <div className="text-sm text-slate-700">{children}</div>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" disabled={loading} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
