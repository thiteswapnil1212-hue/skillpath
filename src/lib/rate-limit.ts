/**
 * Small in-memory fixed-window rate limiter for sensitive API routes.
 *
 * Honest limits: counters live in this server instance's memory, so they
 * reset on restart and are per-instance on serverless hosts — the same
 * guardrail-not-accounting tradeoff as the remote-execution quota. This
 * stops casual abuse and runaway clients; it is not billing-grade or a
 * substitute for a shared store if real accounts arrive.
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
      if (windows.size >= MAX_TRACKED_KEYS) windows.clear();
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

/**
 * Best-effort client identity for rate limiting: the first forwarded-for
 * hop when a proxy sets it, else a shared "unknown" bucket. Spoofable
 * headers only move a caller into another bucket; they cannot raise the
 * per-bucket limit, which is the property that matters here.
 */
export function rateLimitKey(request: Request, scope: string): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  return `${scope}:${forwarded || realIp || "unknown"}`;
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
