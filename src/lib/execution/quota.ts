/**
 * Remote-execution gating: a master switch plus a per-user daily quota.
 *
 * Remote providers (JDoodle / Judge0) are billable, so they stay OFF unless
 * REMOTE_EXECUTION_ENABLED is exactly "true", and a signed-in user may spend
 * at most REMOTE_EXECUTION_DAILY_QUOTA remote runs per UTC day (default 20).
 * Anonymous and demo sessions never reach a provider at all — the routes
 * reject them before this quota is consulted.
 *
 * The counters live in server memory: they are a per-instance guardrail,
 * not billing-grade accounting. They reset when the server restarts or a
 * serverless instance is recycled. The durable audit trail is the JSONL
 * usage log written by src/lib/execution/usage.ts.
 */

export const REMOTE_EXECUTION_DEFAULT_DAILY_QUOTA = 20;
const REMOTE_EXECUTION_MAX_DAILY_QUOTA = 1000;

export function isRemoteExecutionEnabled(): boolean {
  return process.env.REMOTE_EXECUTION_ENABLED === "true";
}

export function getRemoteExecutionDailyQuota(): number {
  const parsed = Number(process.env.REMOTE_EXECUTION_DAILY_QUOTA);
  if (!Number.isFinite(parsed)) return REMOTE_EXECUTION_DEFAULT_DAILY_QUOTA;
  return Math.min(REMOTE_EXECUTION_MAX_DAILY_QUOTA, Math.max(1, Math.floor(parsed)));
}

export type RemoteExecutionQuotaCheck =
  | { allowed: true; remaining: number; limit: number }
  | { allowed: false; remaining: 0; limit: number };

function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

const dailyCounts = new Map<string, { day: string; used: number }>();

/**
 * Checks the caller's daily quota and consumes one run when allowed.
 * Call only after the request has been validated, so malformed requests
 * never burn quota. A run counts even if the provider later fails: the
 * quota limits attempts, not only successful runs.
 */
export function checkRemoteExecutionQuota(userId: string, now = new Date()): RemoteExecutionQuotaCheck {
  const limit = getRemoteExecutionDailyQuota();
  const day = utcDay(now);
  if (dailyCounts.size > 10_000) {
    for (const [key, record] of dailyCounts) {
      if (record.day !== day) dailyCounts.delete(key);
    }
  }
  const key = userId + ":" + day;
  const record = dailyCounts.get(key);
  const used = record && record.day === day ? record.used : 0;
  if (used >= limit) return { allowed: false, remaining: 0, limit };
  dailyCounts.set(key, { day, used: used + 1 });
  return { allowed: true, remaining: limit - (used + 1), limit };
}

/** Clears all in-memory counters. Tests only. */
export function resetRemoteExecutionQuotas(): void {
  dailyCounts.clear();
}
