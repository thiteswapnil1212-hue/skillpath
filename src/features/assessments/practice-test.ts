import { canonicalLocalLearnerId } from "@/features/assessments/local-mastery-store";
import type { AssessmentQuestion, AssessmentQuestionResult } from "@/types/domain";

/**
 * Mock test + custom practice helpers (F19/F12). Everything is local:
 * questions come from the existing check-in bank, missions are real
 * arena missions, and results are recorded only in this browser.
 * No percentile, rank, or comparison with other learners is computed —
 * there is no real cohort to compare against.
 */
export const MOCK_TEST_MINUTES = 20;
export const MOCK_MISSION_COUNT = 3;

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Deterministic with an injected random source, for tests. */
export function pickMockMissions<T extends { id: string }>(
  missions: readonly T[],
  random: () => number = Math.random,
  count: number = MOCK_MISSION_COUNT,
): T[] {
  const shuffled = [...missions];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled.slice(0, Math.max(0, Math.min(count, shuffled.length)));
}

export interface ConceptBreakdown {
  conceptId: string;
  correct: number;
  total: number;
}

/** Per-concept score from the questions asked and their graded results. */
export function conceptBreakdown(
  questions: readonly AssessmentQuestion[],
  results: readonly AssessmentQuestionResult[],
): ConceptBreakdown[] {
  const conceptByQuestion = new Map(questions.map((question) => [question.id, question.conceptId]));
  const byConcept = new Map<string, ConceptBreakdown>();
  for (const result of results) {
    const conceptId = conceptByQuestion.get(result.questionId);
    if (!conceptId) continue;
    const entry = byConcept.get(conceptId) ?? { conceptId, correct: 0, total: 0 };
    entry.total += 1;
    if (result.correct) entry.correct += 1;
    byConcept.set(conceptId, entry);
  }
  return [...byConcept.values()].sort((a, b) => a.conceptId.localeCompare(b.conceptId));
}

export interface MockTestRecord {
  completedAt: string;
  score: number;
  total: number;
  missionsCompleted: number;
  missionsTotal: number;
  secondsUsed: number;
}

export function mockTestKey(learnerId: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access mock tests.");
  return `skillpath:mock-tests:${canonicalLocalLearnerId(learnerId)}`;
}

function isMockTestRecord(value: unknown): value is MockTestRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.completedAt === "string"
    && typeof item.score === "number"
    && typeof item.total === "number"
    && typeof item.missionsCompleted === "number"
    && typeof item.missionsTotal === "number"
    && typeof item.secondsUsed === "number";
}

export function readMockTestRecords(learnerId: string): MockTestRecord[] {
  try {
    const raw = window.localStorage.getItem(mockTestKey(learnerId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter(isMockTestRecord) : [];
  } catch {
    return [];
  }
}

/** Keeps the newest 20 real mock-test results from this browser. */
export function recordMockTest(learnerId: string, record: MockTestRecord): MockTestRecord[] {
  const next = [...readMockTestRecords(learnerId), record].slice(-20);
  window.localStorage.setItem(mockTestKey(learnerId), JSON.stringify(next));
  return next;
}
