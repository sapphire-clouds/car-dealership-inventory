import { Button } from './Button.jsx';

export default function DialogActions({ onCancel, submitLabel, loading, disabled }) {
  return (
    <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button variant="secondary" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" disabled={loading || disabled}>
        {loading ? 'Saving…' : submitLabel}
      </Button>
    </div>
  );
}
