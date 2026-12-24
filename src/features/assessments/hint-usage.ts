import { canonicalLocalLearnerId } from "@/features/assessments/local-mastery-store";
import type { HintLevel } from "@/features/code-execution/mission-hints";

/**
 * Local record of the highest hint-ladder level a learner has opened
 * per mission, in this browser only. It is shown back honestly
 * ("Hints used: level 2") with no penalty, score change, or XP —
 * asking for a hint is part of learning, the record just makes it
 * visible to the learner themselves.
 */
export type HintUsageRecord = Record<string, HintLevel>;

export function hintUsageKey(learnerId: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access hint usage.");
  return `skillpath:hints:${canonicalLocalLearnerId(learnerId)}`;
}

function isHintLevel(value: unknown): value is HintLevel {
  return value === 1 || value === 2 || value === 3;
}

/** Pure merge: opening a level can only raise the recorded level. */
export function withHintLevel(record: HintUsageRecord, missionId: string, level: HintLevel): HintUsageRecord {
  const current = record[missionId] ?? 0;
  if (level <= current) return record;
  return { ...record, [missionId]: level };
}

export function readHintUsage(learnerId: string): HintUsageRecord {
  try {
    const raw = window.localStorage.getItem(hintUsageKey(learnerId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const record: HintUsageRecord = {};
    for (const [missionId, level] of Object.entries(parsed as Record<string, unknown>)) {
      if (isHintLevel(level)) record[missionId] = level;
    }
    return record;
  } catch {
    return {};
  }
}

/** Records an opened hint level; returns the mission's highest level. */
export function recordHintLevel(learnerId: string, missionId: string, level: HintLevel): HintLevel {
  const next = withHintLevel(readHintUsage(learnerId), missionId, level);
  window.localStorage.setItem(hintUsageKey(learnerId), JSON.stringify(next));
  return next[missionId] ?? level;
}

export function highestHintLevel(learnerId: string, missionId: string): HintLevel | null {
  return readHintUsage(learnerId)[missionId] ?? null;
}
