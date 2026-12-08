const store = new Map();

export function cacheGet(key) {
  const hit = store.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    store.delete(key);
    return null;
  }
  return hit.value;
}

export function cacheSet(key, value, ttlMs) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

// 같은 키를 동시에 여러 번 요청하면(예: 100개 종목이 같은 SEC 종목표를 필요로 할 때)
// 실제 다운로드는 한 번만 하고 나머지는 그 결과를 함께 기다립니다.
const inFlight = new Map();

export async function withCache(key, ttlMs, loader) {
  const cached = cacheGet(key);
  if (cached) return { value: cached, fromCache: true };
  if (inFlight.has(key)) return { value: await inFlight.get(key), fromCache: true };

  const promise = (async () => {
    const value = await loader();
    cacheSet(key, value, ttlMs);
    return value;
  })();
  inFlight.set(key, promise);
  try {
    return { value: await promise, fromCache: false };
  } finally {
    inFlight.delete(key);
  }
}
