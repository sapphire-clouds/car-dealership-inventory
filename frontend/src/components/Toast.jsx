import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

// FE-9: success and error toasts for every mutation, announced politely to screen readers.
const ToastContext = createContext(null);
const DISMISS_AFTER_MS = 5000;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (kind, message) => {
      const id = nextId.current++;
      setToasts((all) => [...all, { id, kind, message }]);
      setTimeout(() => dismiss(id), DISMISS_AFTER_MS);
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({
      success: (message) => push('success', message),
      error: (message) => push('error', message),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <section
        aria-label="Notifications"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 sm:justify-end"
      >
        <ul className="flex w-full max-w-sm flex-col gap-2">
          {toasts.map((toast) => (
            <li
              key={toast.id}
              data-kind={toast.kind}
              className={`pointer-events-auto flex items-start justify-between gap-3 rounded-md px-4 py-3 text-sm shadow-lg ${
                toast.kind === 'success' ? 'bg-green-800 text-white' : 'bg-red-800 text-white'
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="rounded px-1 font-bold focus-visible:outline-2 focus-visible:outline-white"
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      </section>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside a ToastProvider');
  return context;
}
