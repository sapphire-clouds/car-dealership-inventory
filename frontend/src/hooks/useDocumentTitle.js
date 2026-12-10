import { useEffect } from 'react';

const APP = 'Car Dealership Inventory';

/** Each route gets its own tab title, which screen readers announce on navigation. */
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${APP}` : APP;
  }, [title]);
}
