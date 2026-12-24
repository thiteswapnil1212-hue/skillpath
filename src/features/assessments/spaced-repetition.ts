import { canonicalLocalLearnerId } from "@/features/assessments/local-mastery-store";
/**
 * Spaced repetition, local and honest.
 *
 * A review is scheduled only from a real event in this browser: passing a
 * mission's hidden tests or completing its viva. Intervals grow +1 day,
 * +3 days, +7 days, then +14 days. Passing a due review advances to the
 * next interval; failing a due review resets to +1 day. Nothing is
 * seeded — a fresh browser has no reviews and shows nothing due.
 */

export interface ReviewRecord {
  conceptId: string;
  /** Index into REVIEW_INTERVAL_DAYS for the next due date. */
  stage: number;
  /** ISO timestamp when the review becomes due. */
  dueAt: string;
  /** ISO timestamp of the last scheduling event. */
  updatedAt: string;
}

export const REVIEW_INTERVAL_DAYS: readonly number[] = [1, 3, 7, 14];

const DAY_MS = 86_400_000;

function dueDate(from: Date, stage: number): string {
  const days = REVIEW_INTERVAL_DAYS[Math.min(stage, REVIEW_INTERVAL_DAYS.length - 1)];
  return new Date(from.getTime() + days * DAY_MS).toISOString();
}

/**
 * Pure scheduling: record a learning event for a concept.
 * - No existing record: first review due in +1 day (stage 0).
 * - Review was due and the learner passed again: advance one stage.
 * - Review was due and the learner failed: reset to stage 0 (+1 day).
 * - Event before the due date (extra practice): schedule unchanged, so
 *   grinding the same mission cannot push reviews away or farm them.
 */
export function scheduleReview(
  records: readonly ReviewRecord[],
  conceptId: string,
  passed: boolean,
  now: Date,
): ReviewRecord[] {
  const existing = records.find((record) => record.conceptId === conceptId);
  if (!existing) {
    if (!passed) return [...records];
    return [...records, { conceptId, stage: 0, dueAt: dueDate(now, 0), updatedAt: now.toISOString() }];
  }
  const isDue = new Date(existing.dueAt).getTime() <= now.getTime();
  if (!isDue) return [...records];
  const stage = passed ? Math.min(existing.stage + 1, REVIEW_INTERVAL_DAYS.length - 1) : 0;
  return records.map((record) => record.conceptId === conceptId
    ? { conceptId, stage, dueAt: dueDate(now, stage), updatedAt: now.toISOString() }
    : record);
}

/** Reviews actually due at `now`, oldest first. */
export function dueReviews(records: readonly ReviewRecord[], now: Date): ReviewRecord[] {
  return records
    .filter((record) => new Date(record.dueAt).getTime() <= now.getTime())
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

export function isReviewRecord(value: unknown): value is ReviewRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.conceptId === "string"
    && typeof record.stage === "number"
    && Number.isInteger(record.stage)
    && record.stage >= 0
    && typeof record.dueAt === "string"
    && !Number.isNaN(Date.parse(record.dueAt))
    && typeof record.updatedAt === "string";
}

export function reviewStorageKey(learnerId: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access review schedule.");
  return `skillpath:reviews:${canonicalLocalLearnerId(learnerId)}`;
}

export function readReviewRecords(learnerId: string): ReviewRecord[] {
  try {
    const raw = window.localStorage.getItem(reviewStorageKey(learnerId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isReviewRecord);
  } catch {
    return [];
  }
}

export function writeReviewRecords(learnerId: string, records: readonly ReviewRecord[]): void {
  window.localStorage.setItem(reviewStorageKey(learnerId), JSON.stringify(records.filter(isReviewRecord)));
}

/** Schedule/advance reviews for every concept a mission covers. */
export function recordReviewEvent(learnerId: string, conceptIds: readonly string[], passed: boolean, now = new Date()): void {
  let records = readReviewRecords(learnerId);
  for (const conceptId of conceptIds) {
    records = scheduleReview(records, conceptId, passed, now);
  }
  writeReviewRecords(learnerId, records);
}
