import { afterEach, describe, expect, it } from "vitest";
import { checkRateLimit, rateLimitKey, resetRateLimitsForTests } from "@/lib/rate-limit";

afterEach(() => {
  resetRateLimitsForTests();
});

describe("rate limiter", () => {
  it("allows up to the limit inside a window, then refuses with a retry delay", () => {
    const start = 1_000_000;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect(checkRateLimit("scope:a", 3, 60_000, start + attempt).allowed).toBe(true);
    }
    const refused = checkRateLimit("scope:a", 3, 60_000, start + 3);
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSeconds).toBeGreaterThan(0);
    expect(refused.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("resets after the window passes", () => {
    const start = 2_000_000;
    expect(checkRateLimit("scope:b", 1, 60_000, start).allowed).toBe(true);
    expect(checkRateLimit("scope:b", 1, 60_000, start + 1_000).allowed).toBe(false);
    expect(checkRateLimit("scope:b", 1, 60_000, start + 60_001).allowed).toBe(true);
  });

  it("keeps separate buckets per key", () => {
    const start = 3_000_000;
    expect(checkRateLimit("scope:c", 1, 60_000, start).allowed).toBe(true);
    expect(checkRateLimit("scope:d", 1, 60_000, start).allowed).toBe(true);
    expect(checkRateLimit("scope:c", 1, 60_000, start).allowed).toBe(false);
  });

  it("ignores forwarded headers without a trusted proxy", () => {
    const forwarded = new Request("http://localhost/api", {
      headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" },
    });
    expect(rateLimitKey(forwarded, "mentor-hint")).toBe("mentor-hint:unknown");
    expect(rateLimitKey(new Request("http://localhost/api"), "mentor-hint")).toBe("mentor-hint:unknown");
  });

  it("keys by the last forwarded hop behind a trusted proxy", () => {
    process.env.TRUST_PROXY_HEADERS = "true";
    try {
      const forwarded = new Request("http://localhost/api", {
        headers: { "x-forwarded-for": "198.51.100.9, 203.0.113.7" },
      });
      // Rotating the client-supplied first hop must not change the bucket.
      const spoofed = new Request("http://localhost/api", {
        headers: { "x-forwarded-for": "192.0.2.55, 203.0.113.7" },
      });
      expect(rateLimitKey(forwarded, "mentor-hint")).toBe("mentor-hint:203.0.113.7");
      expect(rateLimitKey(spoofed, "mentor-hint")).toBe("mentor-hint:203.0.113.7");
    } finally {
      delete process.env.TRUST_PROXY_HEADERS;
    }
  });
});
