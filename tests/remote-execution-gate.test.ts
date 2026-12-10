import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkRemoteExecutionQuota,
  getRemoteExecutionDailyQuota,
  isRemoteExecutionEnabled,
  resetRemoteExecutionQuotas,
} from "@/lib/execution/quota";
import { isRemoteExecutionUsageDate, summarizeRemoteExecutionUsage, type RemoteExecutionUsageEntry } from "@/lib/execution/usage";

afterEach(() => {
  vi.unstubAllEnvs();
  resetRemoteExecutionQuotas();
});

describe("remote execution gating", () => {
  it("stays off unless REMOTE_EXECUTION_ENABLED is exactly true", () => {
    expect(isRemoteExecutionEnabled()).toBe(false);
    vi.stubEnv("REMOTE_EXECUTION_ENABLED", "1");
    expect(isRemoteExecutionEnabled()).toBe(false);
    vi.stubEnv("REMOTE_EXECUTION_ENABLED", "true");
    expect(isRemoteExecutionEnabled()).toBe(true);
  });

  it("defaults the daily quota to 20 and clamps configured values", () => {
    expect(getRemoteExecutionDailyQuota()).toBe(20);
    vi.stubEnv("REMOTE_EXECUTION_DAILY_QUOTA", "5");
    expect(getRemoteExecutionDailyQuota()).toBe(5);
    vi.stubEnv("REMOTE_EXECUTION_DAILY_QUOTA", "0");
    expect(getRemoteExecutionDailyQuota()).toBe(1);
    vi.stubEnv("REMOTE_EXECUTION_DAILY_QUOTA", "99999");
    expect(getRemoteExecutionDailyQuota()).toBe(1000);
    vi.stubEnv("REMOTE_EXECUTION_DAILY_QUOTA", "not-a-number");
    expect(getRemoteExecutionDailyQuota()).toBe(20);
  });

  it("allows runs up to the daily quota, then denies them", () => {
    vi.stubEnv("REMOTE_EXECUTION_DAILY_QUOTA", "2");
    expect(checkRemoteExecutionQuota("user-1")).toEqual({ allowed: true, remaining: 1, limit: 2 });
    expect(checkRemoteExecutionQuota("user-1")).toEqual({ allowed: true, remaining: 0, limit: 2 });
    expect(checkRemoteExecutionQuota("user-1")).toEqual({ allowed: false, remaining: 0, limit: 2 });
  });

  it("tracks quotas per user and resets on a new UTC day", () => {
    vi.stubEnv("REMOTE_EXECUTION_DAILY_QUOTA", "1");
    const today = new Date("2026-12-10T10:00:00Z");
    const tomorrow = new Date("2026-12-11T10:00:00Z");
    expect(checkRemoteExecutionQuota("user-1", today).allowed).toBe(true);
    expect(checkRemoteExecutionQuota("user-2", today).allowed).toBe(true);
    expect(checkRemoteExecutionQuota("user-1", today).allowed).toBe(false);
    expect(checkRemoteExecutionQuota("user-1", tomorrow).allowed).toBe(true);
  });
});

describe("remote execution usage summary", () => {
  it("validates usage dates", () => {
    expect(isRemoteExecutionUsageDate("2026-12-10")).toBe(true);
    expect(isRemoteExecutionUsageDate("10-12-2026")).toBe(false);
    expect(isRemoteExecutionUsageDate("../../etc/passwd")).toBe(false);
  });

  it("aggregates runs by provider, outcome, and user", () => {
    const entries: RemoteExecutionUsageEntry[] = [
      { occurredAt: "2026-12-10T10:00:00Z", userId: "user-1", provider: "judge0", language: "typescript", kind: "run", outcome: "completed", durationMs: 120 },
      { occurredAt: "2026-12-10T10:05:00Z", userId: "user-1", provider: "judge0", language: "typescript", kind: "submit", outcome: "hidden-tests:5/5", durationMs: 300 },
      { occurredAt: "2026-12-10T10:06:00Z", userId: "user-2", provider: "jdoodle", language: "javascript", kind: "run", outcome: "provider-timeout", durationMs: 12000 },
    ];
    expect(summarizeRemoteExecutionUsage("2026-12-10", entries)).toEqual({
      date: "2026-12-10",
      totalRuns: 3,
      byProvider: { judge0: 2, jdoodle: 1 },
      byOutcome: { completed: 1, "hidden-tests:5/5": 1, "provider-timeout": 1 },
      byUser: [
        { userId: "user-1", runs: 2 },
        { userId: "user-2", runs: 1 },
      ],
      totalDurationMs: 12420,
    });
  });
});
