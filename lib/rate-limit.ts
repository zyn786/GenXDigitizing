/**
 * Shared in-memory rate limiter for public API endpoints.
 *
 * Per server instance only: on serverless hosting each instance keeps its own
 * counts, so this slows abuse rather than stopping it. A shared store
 * (Upstash, DynamoDB) is the real fix and is still on the list.
 *
 * Memory is bounded. The store used to keep every key it ever saw and nothing
 * called the cleanup, so a flood of requests with varied keys (the client IP
 * header is caller-controlled) grew it without limit. Each bucket now prunes
 * expired entries as it fills, and past MAX_KEYS drops its oldest entries.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const stores = new Map<string, Map<string, RateLimitEntry>>();

/** Most keys one bucket may hold before old ones are evicted. */
export const MAX_KEYS = 10_000;

function prune(map: Map<string, RateLimitEntry>, now: number) {
  for (const [key, entry] of map) {
    if (now > entry.resetAt) map.delete(key);
  }
  // Still full of live entries: evict in insertion order (oldest first).
  if (map.size >= MAX_KEYS) {
    let excess = map.size - Math.floor(MAX_KEYS * 0.9);
    for (const key of map.keys()) {
      if (excess-- <= 0) break;
      map.delete(key);
    }
  }
}

/**
 * Check if a request should be allowed.
 * @param bucket  Namespace (e.g. "subscribe", "blog-comments")
 * @param key     Identifier (usually IP address)
 * @param max     Max requests allowed in the window
 * @param windowMs Window size in milliseconds (default 15 min)
 * @returns true if allowed, false if rate limited
 */
export function checkRateLimit(
  bucket: string,
  key: string,
  max: number = 5,
  windowMs: number = 15 * 60 * 1000,
  now: number = Date.now()
): boolean {
  let map = stores.get(bucket);
  if (!map) {
    map = new Map();
    stores.set(bucket, map);
  }

  const entry = map.get(key);

  if (!entry || now > entry.resetAt) {
    if (!entry && map.size >= MAX_KEYS) prune(map, now);
    map.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (entry.count >= max) return false;
  entry.count++;
  return true;
}

/** Clean up stale entries (kept for callers; checkRateLimit now prunes itself). */
export function cleanupRateLimit(bucket: string): void {
  const map = stores.get(bucket);
  if (map) prune(map, Date.now());
}

/** Number of keys a bucket holds (for tests and diagnostics). */
export function rateLimitSize(bucket: string): number {
  return stores.get(bucket)?.size ?? 0;
}

/**
 * Best-effort client address, the same way for every route. Takes the first
 * x-forwarded-for hop (what the visitor's side reports). That value can be
 * forged, which is why this limiter is a speed bump, not a lock.
 */
export function clientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  const first = xff?.split(",")[0]?.trim();
  return (first || headers.get("x-real-ip") || "unknown").slice(0, 64);
}
