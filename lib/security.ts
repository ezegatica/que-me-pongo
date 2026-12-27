import { createHash, timingSafeEqual } from 'crypto';
import { isIP } from 'net';

/**
 * Constant-time string comparison using SHA-256 digests so neither
 * matching prefix length nor total secret length is leaked.
 */
export function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a, 'utf8').digest();
  const hashB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(hashA, hashB);
}

/**
 * Sanitizes a post-login redirect target so it can only resolve to a
 * relative same-origin path (blocks //evil.com, /\evil.com, control chars,
 * and external URLs / javascript: schemes).
 */
export function sanitizeNextPath(
  raw: string | null | undefined,
  fallback = '/app'
): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return fallback;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback;
  if (trimmed.includes('\\') || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return fallback;
    if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Validates that a Web Push subscription endpoint is a public HTTPS URL
 * (prevents SSRF against loopback, link-local metadata, private networks,
 * custom ports, or non-HTTPS schemes).
 */
export function isSafePushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname || !hostname.includes('.')) return false;
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return false;
  }

  // Block raw IPv4 / IPv6 literals (prevents loopback, RFC1918, link-local, etc.)
  if (isIP(hostname) !== 0) return false;

  return true;
}

export function isValidBase64Key(
  raw: unknown,
  minLen: number,
  maxLen: number
): raw is string {
  if (typeof raw !== 'string') return false;
  if (raw.length < minLen || raw.length > maxLen) return false;
  return /^[A-Za-z0-9+/=_-]+$/.test(raw);
}

export function isPositiveInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0;
}

export function isValidIsoDate(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

export function isValidCityInput(
  city: unknown
): city is { name: string; country: string; lat: number; lon: number } {
  if (!city || typeof city !== 'object') return false;
  const c = city as Record<string, unknown>;
  if (typeof c.name !== 'string') return false;
  if (typeof c.country !== 'string') return false;
  const name = c.name.trim();
  const country = c.country.trim();
  if (name.length < 1 || name.length > 120) return false;
  if (country.length < 1 || country.length > 60) return false;
  if (typeof c.lat !== 'number' || !Number.isFinite(c.lat)) return false;
  if (typeof c.lon !== 'number' || !Number.isFinite(c.lon)) return false;
  if (c.lat < -90 || c.lat > 90) return false;
  if (c.lon < -180 || c.lon > 180) return false;
  return true;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

const rateLimitStores = new Map<string, Map<string, number[]>>();
const MAX_KEYS_PER_STORE = 1000;

export function checkSlidingRateLimit(
  storeName: string,
  key: string,
  windowMs: number,
  maxRequests: number
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  let buckets = rateLimitStores.get(storeName);
  if (!buckets) {
    buckets = new Map<string, number[]>();
    rateLimitStores.set(storeName, buckets);
  }

  const now = Date.now();
  const cutoff = now - windowMs;

  // Periodically prune expired keys to bound memory usage
  if (buckets.size > MAX_KEYS_PER_STORE) {
    for (const [k, timestamps] of buckets.entries()) {
      const alive = timestamps.filter(ts => ts > cutoff);
      if (alive.length === 0) {
        buckets.delete(k);
      } else {
        buckets.set(k, alive);
      }
    }
    if (buckets.size > MAX_KEYS_PER_STORE) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) buckets.delete(oldestKey);
    }
  }

  const recent = (buckets.get(key) ?? []).filter(ts => ts > cutoff);
  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    buckets.set(key, recent);
    return { allowed: false, retryAfterSeconds };
  }

  recent.push(now);
  buckets.set(key, recent);
  return { allowed: true };
}
