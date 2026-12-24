import { canonicalLocalLearnerId, localStorageKeysWithPrefix } from "@/features/assessments/local-mastery-store";
/**
 * Solution attempt history (F13): one record per real hidden-test submit
 * in this browser — date, language, tests passed, and the highest hint
 * level opened for that mission at submit time. No code snapshots are
 * stored (drafts already keep the learner's current code), and nothing
 * is seeded.
 */
export interface AttemptRecord {
  missionId: string;
  at: string;
  language: string;
  passed: number;
  total: number;
  hintLevel: number | null;
}

export const MAX_ATTEMPT_RECORDS = 200;

export function attemptHistoryKey(learnerId: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access attempt history.");
  return `skillpath:attempts:${canonicalLocalLearnerId(learnerId)}`;
}

function isAttemptRecord(value: unknown): value is AttemptRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.missionId === "string"
    && typeof item.at === "string"
    && typeof item.language === "string"
    && typeof item.passed === "number"
    && typeof item.total === "number"
    && (item.hintLevel === null || typeof item.hintLevel === "number");
}

/** Pure append with a cap, so local storage cannot grow without bound. */
export function withAttempt(list: readonly AttemptRecord[], attempt: AttemptRecord): AttemptRecord[] {
  return [...list, attempt].slice(-MAX_ATTEMPT_RECORDS);
}

export function readAttempts(learnerId: string, missionId?: string): AttemptRecord[] {
  try {
    // Merge legacy per-id attempt lists into the canonical record.
    const seen = new Set<string>();
    const records: AttemptRecord[] = [];
    for (const key of [attemptHistoryKey(learnerId), ...localStorageKeysWithPrefix("skillpath:attempts:")]) {
      try {
        const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
        for (const record of Array.isArray(parsed) ? parsed.filter(isAttemptRecord) : []) {
          const stamp = `${record.missionId}|${record.at}|${record.language}|${record.passed}/${record.total}`;
          if (!seen.has(stamp)) { seen.add(stamp); records.push(record); }
        }
      } catch { /* skip unreadable legacy list */ }
    }
    records.sort((a, b) => a.at.localeCompare(b.at));
    return missionId ? records.filter((record) => record.missionId === missionId) : records;
  } catch {
    return [];
  }
}

export function recordAttempt(learnerId: string, attempt: AttemptRecord): void {
  const next = withAttempt(readAttempts(learnerId), attempt);
  window.localStorage.setItem(attemptHistoryKey(learnerId), JSON.stringify(next));
}
