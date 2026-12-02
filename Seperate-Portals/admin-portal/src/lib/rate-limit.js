import crypto from 'crypto';

const globalForRateLimit = globalThis;

if (!globalForRateLimit.__srdRateLimitBuckets) {
  globalForRateLimit.__srdRateLimitBuckets = new Map();
}

const buckets = globalForRateLimit.__srdRateLimitBuckets;

export function getClientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp.trim();
  }
  return '127.0.0.1';
}

export function hashClientIp(ip) {
  const salt = process.env.SESSION_SECRET || 'srd-dev-ip-salt';
  return crypto.createHash('sha256').update(`${ip}:${salt}`).digest('hex');
}

/**
 * Simple sliding-window rate limiter keyed by namespace + client IP.
 * Note: For multi-region/serverless production, pair with edge/Redis rate limiting.
 */
export function checkRateLimit(namespace, ip, maxRequests = 15, windowMs = 60_000) {
  const now = Date.now();
  const key = `${namespace}:${ip}`;
  const cutoff = now - windowMs;

  const existing = buckets.get(key) || [];
  const recent = existing.filter((ts) => ts > cutoff);

  if (recent.length >= maxRequests) {
    buckets.set(key, recent);
    const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  recent.push(now);
  buckets.set(key, recent);

  // Opportunistic cleanup so map stays bounded
  if (buckets.size > 5000) {
    for (const [entryKey, timestamps] of buckets.entries()) {
      if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
        buckets.delete(entryKey);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - recent.length),
    retryAfterSec: 0,
  };
}
