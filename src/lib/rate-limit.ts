/**
 * Small in-memory fixed-window rate limiter for sensitive API routes.
 *
 * Honest limits: counters live in this server instance's memory, so they
 * reset on restart and are per-instance on serverless hosts — the same
 * guardrail-not-accounting tradeoff as the remote-execution quota. This
 * stops casual abuse and runaway clients; it is not billing-grade or a
 * substitute for a shared store if real accounts arrive.
 *
 * Client identity: forwarded headers are only trusted when a known proxy
 * in front of the app sets them (Vercel, or TRUST_PROXY_HEADERS=true for
 * another trusted reverse proxy), and then only the LAST x-forwarded-for
 * hop — the one the trusted proxy appended. The first hop is
 * client-supplied; rotating it must not mint fresh buckets. Without a
 * trusted proxy the headers are ignored and callers share the "unknown"
 * bucket (fail-closed: stricter, never looser).
 */

interface WindowEntry {
  count: number;
  resetAt: number;
}

const windows = new Map<string, WindowEntry>();
const MAX_TRACKED_KEYS = 10_000;

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds until the current window resets; 0 when allowed. */
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  const entry = windows.get(key);
  if (!entry || entry.resetAt <= now) {
    if (windows.size >= MAX_TRACKED_KEYS) {
      for (const [trackedKey, tracked] of windows) {
        if (tracked.resetAt <= now) windows.delete(trackedKey);
      }
      // Still full of live windows: evict soonest-expiring entries only.
      // Never clear every counter — that resets limits for everyone,
      // including an attacker mid-burst.
      while (windows.size >= MAX_TRACKED_KEYS) {
        let oldestKey: string | null = null;
        let oldestResetAt = Number.POSITIVE_INFINITY;
        for (const [trackedKey, tracked] of windows) {
          if (tracked.resetAt < oldestResetAt) {
            oldestResetAt = tracked.resetAt;
            oldestKey = trackedKey;
          }
        }
        if (oldestKey === null) break;
        windows.delete(oldestKey);
      }
    }
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function trustedProxyHeaders(): boolean {
  return process.env.VERCEL === "1" || process.env.TRUST_PROXY_HEADERS === "true";
}

/**
 * Client identity for rate limiting. Behind a trusted proxy, the last
 * x-forwarded-for hop is the address the proxy itself observed; earlier
 * hops are client claims. x-real-ip is likewise proxy-set only. Without
 * a trusted proxy both headers are ignored.
 */
export function rateLimitClientId(request: Request): string {
  if (!trustedProxyHeaders()) return "unknown";
  const hops = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((hop) => hop.trim())
    .filter(Boolean);
  const lastHop = hops[hops.length - 1];
  if (lastHop) return lastHop.slice(0, 64);
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 64) : "unknown";
}

export function rateLimitKey(request: Request, scope: string): string {
  return `${scope}:${rateLimitClientId(request)}`;
}

/** Bucket keyed by both client address and a verified identity, when known. */
export function rateLimitKeyForIdentity(
  request: Request,
  scope: string,
  identityId: string | null | undefined,
): string {
  return identityId
    ? `${scope}:${rateLimitClientId(request)}:${identityId.slice(0, 128)}`
    : rateLimitKey(request, scope);
}

export function rateLimitResponse(retryAfterSeconds: number): Response {
  return Response.json(
    {
      ok: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests in a short time. Wait a moment and try again.",
      },
    },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

/** Test helper: clears all counters so cases cannot leak into each other. */
export function resetRateLimitsForTests(): void {
  windows.clear();
}
