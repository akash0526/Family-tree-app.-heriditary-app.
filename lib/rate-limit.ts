/**
 * A small, bounded fixed-window limiter for server actions.
 *
 * The previous implementation lived inline in app/connections/actions.ts and had three
 * defects this replaces:
 *   - keys came from `x-forwarded-for`, which a client controls unless an ingress
 *     rewrites it, and which was read *before* authentication, so anonymous traffic
 *     could grow the map;
 *   - entries were never evicted, so the Map grew without bound for the life of the
 *     process (a heap leak reachable through one public endpoint);
 *   - the comment said "1 per minute" while the code allowed 5.
 *
 * Callers must key this on an authenticated principal id. Note the limits that remain:
 * an in-process counter is per instance, so a multi-instance or serverless deployment
 * needs a shared store (or, for invitations, the per-inviter cap enforced in
 * atlas_private, which holds regardless of how many app instances exist).
 */

export type RateDecision = { allowed: boolean; remaining: number; retryAfterMs: number };

export type RateLimitOptions = {
  /** Accepted attempts per window per key. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /** Hard ceiling on tracked keys; the oldest window is dropped when exceeded. */
  maxKeys?: number;
};

export type RateLimiter = {
  check(key: string, now?: number): RateDecision;
  /** Number of keys currently held. Exposed for tests and metrics. */
  size(): number;
};

export const inviteRateLimit: RateLimitOptions = { limit: 5, windowMs: 60_000, maxKeys: 10_000 };

export function createRateLimiter({ limit, windowMs, maxKeys = 10_000 }: RateLimitOptions): RateLimiter {
  if (!(limit > 0) || !(windowMs > 0) || !(maxKeys > 0)) throw new Error('Rate limits must be positive.');
  const windows = new Map<string, { count: number; resetAt: number }>();

  return {
    check(key, now = Date.now()) {
      // Opportunistic eviction keeps the map proportional to traffic in the last window
      // rather than to the number of distinct keys ever seen.
      for (const [stale, record] of windows) {
        if (record.resetAt <= now) windows.delete(stale);
      }
      while (windows.size >= maxKeys) {
        const oldest = windows.keys().next();
        if (oldest.done) break;
        windows.delete(oldest.value);
      }

      const record = windows.get(key);
      if (!record || record.resetAt <= now) {
        windows.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, remaining: limit - 1, retryAfterMs: 0 };
      }
      if (record.count >= limit) return { allowed: false, remaining: 0, retryAfterMs: record.resetAt - now };
      record.count += 1;
      return { allowed: true, remaining: limit - record.count, retryAfterMs: 0 };
    },
    size: () => windows.size,
  };
}
