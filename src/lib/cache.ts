interface Entry {
  expiresAt: number;
  value: Promise<unknown>;
}

const store = new Map<string, Entry>();

/** Share one request between concurrent callers, and keep its result for `ttlMs`. */
export function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expiresAt > now) return hit.value as Promise<T>;

  const value = loader();
  store.set(key, { expiresAt: now + ttlMs, value });
  value.catch(() => {
    if (store.get(key)?.value === value) store.delete(key);
  });
  return value;
}
