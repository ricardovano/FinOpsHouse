type Bucket = { count: number; resetAt: number };

const globalForLimiter = globalThis as unknown as {
  finopsLimiter?: Map<string, Bucket>;
};

const buckets = globalForLimiter.finopsLimiter ?? new Map<string, Bucket>();
globalForLimiter.finopsLimiter = buckets;

/**
 * Rate limit simples em memória (suficiente para uma instância única).
 * Para múltiplas instâncias, trocar por Redis/Upstash.
 */
export function checkRateLimit(
  key: string,
  opts: { limit: number; windowMs: number },
) {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
    return { allowed: true, remaining: opts.limit - 1, retryAfterMs: 0 };
  }

  if (bucket.count >= opts.limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterMs: bucket.resetAt - now,
    };
  }

  bucket.count += 1;
  return {
    allowed: true,
    remaining: opts.limit - bucket.count,
    retryAfterMs: 0,
  };
}

export function resetRateLimit(key: string) {
  buckets.delete(key);
}
