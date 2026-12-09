const MESSAGES = {
  STALE_VERSION:
    'This vehicle was changed by someone else. Close this dialog and reopen it to load the latest version.',
};

/** Form-level error for failures that are not about a single field. */
export default function FormAlert({ error }) {
  if (!error || (error.code === 'VALIDATION_ERROR' && Object.keys(error.fieldErrors).length)) {
    return null;
  }
  return (
    <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      {MESSAGES[error.code] ?? error.message}
    </p>
  );
}
