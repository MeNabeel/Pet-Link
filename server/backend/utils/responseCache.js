/**
 * Lightweight in-memory TTL response cache for Express GET endpoints.
 * Dramatically reduces Supabase PostgreSQL egress for shared public catalogs
 * (Products, Categories, Marketplace, Public Shelters) with automatic
 * invalidation on writes.
 */
const MAX_CACHE_ENTRIES = 200;
const store = new Map(); // key -> { body, statusCode, expiresAt, namespace }

const evictIfNeeded = () => {
  const now = Date.now();
  for (const [k, entry] of store.entries()) {
    if (entry.expiresAt <= now) {
      store.delete(k);
    }
  }
  while (store.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
  }
};

const clearCache = (...namespaces) => {
  if (!namespaces || namespaces.length === 0) {
    store.clear();
    return;
  }
  const targetSet = new Set(namespaces);
  for (const [k, entry] of store.entries()) {
    if (targetSet.has(entry.namespace)) {
      store.delete(k);
    }
  }
};

/**
 * Caches successful JSON GET responses for `ttlSeconds`.
 */
const cacheResponse = (namespace, ttlSeconds = 60) => {
  const ttlMs = Math.max(5, Number(ttlSeconds) || 60) * 1000;
  return (req, res, next) => {
    if (req.method !== 'GET') return next();
    const key = `${namespace}:${req.originalUrl}`;
    const existing = store.get(key);

    if (existing && existing.expiresAt > Date.now()) {
      res.set('X-Cache', 'HIT');
      res.set('Cache-Control', `public, max-age=${Math.min(ttlSeconds, 60)}`);
      return res.status(existing.statusCode).json(existing.body);
    }

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        evictIfNeeded();
        store.set(key, {
          body,
          statusCode: res.statusCode,
          expiresAt: Date.now() + ttlMs,
          namespace
        });
        res.set('X-Cache', 'MISS');
        res.set('Cache-Control', `public, max-age=${Math.min(ttlSeconds, 60)}`);
      }
      return originalJson(body);
    };

    return next();
  };
};

/**
 * Invalidates one or more cache namespaces whenever a write succeeds (2xx).
 */
const invalidateOnMutation = (...namespaces) => {
  return (req, res, next) => {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        clearCache(...namespaces);
      }
    });
    return next();
  };
};

module.exports = {
  cacheResponse,
  invalidateOnMutation,
  clearCache
};
