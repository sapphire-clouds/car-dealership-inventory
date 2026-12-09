// FE-8: every async view shows loading, empty and error states, with retry on error.
export default function AsyncState({
  loading = false,
  error = null,
  empty = false,
  emptyMessage = 'Nothing here yet.',
  onRetry,
  children,
}) {
  if (loading) {
    return (
      <div role="status" className="flex items-center gap-2 p-6 text-slate-600">
        <span
          aria-hidden="true"
          className="h-4 w-4 motion-safe:animate-spin rounded-full border-2 border-slate-300 border-t-slate-700"
        />
        Loading…
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
        <p className="font-medium">Something went wrong</p>
        <p className="text-sm">{error.message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-md bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            Retry
          </button>
        )}
      </div>
    );
  }
  if (empty) {
    return <p className="p-6 text-center text-slate-600">{emptyMessage}</p>;
  }
  return children;
}
