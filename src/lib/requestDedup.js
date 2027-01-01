/**
 * Lightweight in-flight GET request deduplication to prevent duplicate concurrent
 * fetches from React StrictMode double-effects or rapid repeated clicks.
 * Keys are scoped by user identity, endpoint, and query parameters, and cleared on logout.
 */

const inFlightRequests = new Map();
let cacheEpoch = 0;

export function buildScopedDedupKey(userScope, endpoint, params) {
  const scope = userScope || 'anon';
  const serializedParams =
    typeof params === 'string'
      ? params
      : params
        ? JSON.stringify(
            Object.keys(params)
              .sort()
              .reduce((acc, k) => {
                acc[k] = params[k];
                return acc;
              }, {})
          )
        : '';
  return `${cacheEpoch}:${scope}:${endpoint}:${serializedParams}`;
}

export function dedupRequest(key, fetcher) {
  const existing = inFlightRequests.get(key);
  if (existing) {
    return existing;
  }

  const promise = Promise.resolve()
    .then(fetcher)
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, promise);
  return promise;
}

export function clearDedupCache() {
  cacheEpoch += 1;
  inFlightRequests.clear();
}

export function getInFlightCount() {
  return inFlightRequests.size;
}
