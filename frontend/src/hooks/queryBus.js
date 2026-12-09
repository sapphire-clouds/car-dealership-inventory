// A tiny invalidation bus: queries subscribe to tags, mutations invalidate them (SRS 7.1).
const listeners = new Map();

export function subscribe(tags, listener) {
  for (const tag of tags) {
    if (!listeners.has(tag)) listeners.set(tag, new Set());
    listeners.get(tag).add(listener);
  }
  return () => {
    for (const tag of tags) listeners.get(tag)?.delete(listener);
  };
}

export function invalidate(tags) {
  const notified = new Set();
  for (const tag of tags) {
    for (const listener of listeners.get(tag) ?? []) {
      if (notified.has(listener)) continue;
      notified.add(listener);
      listener();
    }
  }
}
