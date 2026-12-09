export function vehicleLabel(v) {
  return [v.year, v.make, v.model, v.trim].filter(Boolean).join(' ');
}

export function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
