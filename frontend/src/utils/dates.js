/** "2026-06-03 14:22 UTC": unambiguous for a multi-timezone team. */
export function formatDateTime(iso) {
  if (!iso) return '—';
  return `${new Date(iso).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}
