import { canonicalLocalLearnerId, localStorageKeysWithPrefix } from "@/features/assessments/local-mastery-store";
/**
 * Pure helpers for the growth features: WhatsApp share links, the daily
 * challenge pick, learn-from-mistakes derivation, parent-report summary,
 * lesson-plan assembly, and the copy-check similarity signal.
 *
 * Honesty rules baked in: nothing here invents data. Every function works
 * only from records passed in (real local progress, recorded attempts, or
 * clearly labelled sample data chosen by the caller), mastery figures are
 * estimates, and the similarity signal is a gentle "worth a look" flag —
 * never a cheating verdict.
 */

export const SITE_URL = "https://skillpath-rose.vercel.app";

/** wa.me share link. The teacher/student taps it and sends it themselves;
 * SkillPath never sends a WhatsApp message on anyone's behalf. */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function announcementShareText(title: string, body: string): string {
  return `SkillPath announcement: ${title}\n${body}\nOpen SkillPath: ${SITE_URL}/student`;
}

export function assignmentShareText(title: string, dueLabel?: string): string {
  const due = dueLabel && dueLabel !== "No due date" ? ` (${dueLabel})` : "";
  return `SkillPath assignment: ${title}${due}\nOpen SkillPath to start: ${SITE_URL}/student`;
}

/** Deterministic string hash so the same date always picks the same daily
 * challenge on every device, with no server involved. */
export function dateSeed(dateKey: string): number {
  let hash = 2166136261;
  for (let index = 0; index < dateKey.length; index += 1) {
    hash ^= dateKey.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function todayKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export interface DailyChallenge<TMission> {
  dateKey: string;
  mission: TMission;
  /** Seed for drawing the 3 questions, so they are stable for the day. */
  questionSeed: number;
}

export function pickDailyChallenge<TMission extends { id: string }>(
  missions: readonly TMission[],
  now = new Date(),
): DailyChallenge<TMission> | null {
  if (missions.length === 0) return null;
  const key = todayKey(now);
  const seed = dateSeed(key);
  return { dateKey: key, mission: missions[seed % missions.length], questionSeed: seed };
}

/** Small deterministic PRNG (mulberry32) for date-seeded question draws. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DailyRecord {
  dateKey: string;
  missionId: string;
  questionsCorrect: number;
  questionsTotal: number;
  completedAt: string;
}

export function dailyRecordKey(learnerId: string): string {
  return `skillpath:daily:${canonicalLocalLearnerId(learnerId)}`;
}

function isDailyRecord(value: unknown): value is DailyRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.dateKey === "string"
    && typeof item.missionId === "string"
    && typeof item.questionsCorrect === "number"
    && typeof item.questionsTotal === "number"
    && typeof item.completedAt === "string";
}

export function readDailyRecords(learnerId: string): DailyRecord[] {
  try {
    const byDate = new Map<string, DailyRecord>();
    for (const key of [dailyRecordKey(learnerId), ...localStorageKeysWithPrefix("skillpath:daily:")]) {
      try {
        const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
        for (const record of Array.isArray(parsed) ? parsed.filter(isDailyRecord) : []) byDate.set(record.dateKey, record);
      } catch { /* skip unreadable legacy list */ }
    }
    return [...byDate.values()].sort((a, b) => a.dateKey.localeCompare(b.dateKey)).slice(-90);
  } catch {
    return [];
  }
}

export function recordDailyChallenge(learnerId: string, record: DailyRecord): DailyRecord[] {
  const existing = readDailyRecords(learnerId).filter((item) => item.dateKey !== record.dateKey);
  const next = [...existing, record].slice(-90);
  try {
    window.localStorage.setItem(dailyRecordKey(learnerId), JSON.stringify(next));
  } catch {
    // Storage blocked: the in-memory result still shows this session.
  }
  return next;
}

export interface MistakeItem {
  kind: "mission" | "question";
  /** Mission id or question id. */
  id: string;
  conceptId: string | null;
  detail: string;
  at: string | null;
}

/**
 * Learn-from-mistakes set, derived only from real records: missions whose
 * latest recorded submit did not pass every hidden test, and check-in
 * questions answered wrong in the saved assessment result. No records in,
 * empty set out — the UI shows an honest empty state.
 */
export function deriveMistakes(input: {
  attempts: readonly { missionId: string; at: string; passed: number; total: number }[];
  missionConcept: (missionId: string) => string | null;
  wrongQuestionIds: readonly string[];
  questionConcept: (questionId: string) => string | null;
  assessmentAt: string | null;
}): MistakeItem[] {
  const latestByMission = new Map<string, { at: string; passed: number; total: number }>();
  for (const attempt of input.attempts) {
    const current = latestByMission.get(attempt.missionId);
    if (!current || attempt.at > current.at) latestByMission.set(attempt.missionId, attempt);
  }
  const missionMistakes: MistakeItem[] = [...latestByMission.entries()]
    .filter(([, attempt]) => attempt.total > 0 && attempt.passed < attempt.total)
    .map(([missionId, attempt]) => ({
      kind: "mission" as const,
      id: missionId,
      conceptId: input.missionConcept(missionId),
      detail: `Latest submit passed ${attempt.passed} of ${attempt.total} hidden tests.`,
      at: attempt.at,
    }))
    .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  const questionMistakes: MistakeItem[] = input.wrongQuestionIds.map((questionId) => ({
    kind: "question" as const,
    id: questionId,
    conceptId: input.questionConcept(questionId),
    detail: "Answered wrong in your saved check-in.",
    at: input.assessmentAt,
  }));
  return [...missionMistakes, ...questionMistakes];
}

/** Concepts appearing most in the mistake set, weakest first. */
export function mistakeConcepts(mistakes: readonly MistakeItem[]): string[] {
  const counts = new Map<string, number>();
  for (const mistake of mistakes) {
    if (!mistake.conceptId) continue;
    counts.set(mistake.conceptId, (counts.get(mistake.conceptId) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([conceptId]) => conceptId);
}

export interface ParentReportData {
  missionsCompleted: number;
  missionsTotal: number;
  attemptsThisWeek: number;
  activeDaysThisWeek: number;
  streakDays: number;
  strongestConcept: string | null;
  nextFocusConcept: string | null;
  masteryEstimates: Array<{ conceptId: string; percent: number }>;
  hasAnyRecord: boolean;
}

/**
 * Weekly parent summary from real local records only. No grades are
 * invented: mastery stays an estimate and an empty record set is reported
 * as empty.
 */
export function buildParentReport(input: {
  completedMissionIds: readonly string[];
  missionsTotal: number;
  attempts: readonly { at: string }[];
  dailyRecords: readonly DailyRecord[];
  mastery: readonly { conceptId: string; probability: number }[];
  /** A completed check-in is real practice even with zero missions. */
  hasAssessmentRecord?: boolean;
  streakDays: number;
  now?: Date;
}): ParentReportData {
  const now = input.now ?? new Date();
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const attemptsThisWeek = input.attempts.filter((attempt) => new Date(attempt.at).getTime() >= weekAgo).length;
  const activeDays = new Set<string>();
  for (const attempt of input.attempts) {
    if (new Date(attempt.at).getTime() >= weekAgo) activeDays.add(attempt.at.slice(0, 10));
  }
  for (const record of input.dailyRecords) {
    if (new Date(record.completedAt).getTime() >= weekAgo) activeDays.add(record.dateKey);
  }
  // Mastery alone is NOT a record: demo/sample estimates must never
  // produce a "real practice" report. Only actual practice counts.
  const hasAnyRecord = input.completedMissionIds.length > 0
    || input.attempts.length > 0
    || input.dailyRecords.length > 0
    || input.hasAssessmentRecord === true;
  const estimates = hasAnyRecord
    ? input.mastery
      .map((item) => ({ conceptId: item.conceptId, percent: Math.round(item.probability * 100) }))
      .sort((a, b) => b.percent - a.percent)
    : [];
  return {
    missionsCompleted: input.completedMissionIds.length,
    missionsTotal: input.missionsTotal,
    attemptsThisWeek,
    activeDaysThisWeek: activeDays.size,
    streakDays: input.streakDays,
    strongestConcept: estimates[0]?.conceptId ?? null,
    nextFocusConcept: estimates.length > 1 ? estimates[estimates.length - 1].conceptId : null,
    masteryEstimates: estimates,
    hasAnyRecord,
  };
}

export interface LessonPlan {
  conceptId: string;
  objective: string;
  workedExamples: string[];
  practiceMissionIds: string[];
  exitCheck: string;
}

/**
 * Suggested lesson plan assembled from the existing notes corpus and
 * mission list. It is a suggestion for the teacher to edit, labelled as
 * such in the UI — not a generated curriculum claim.
 */
export function buildLessonPlan(input: {
  conceptId: string;
  conceptTitle: string;
  noteExample: string | null;
  noteMistakes: string | null;
  noteWhenToUse: string | null;
  missionIdsForConcept: readonly string[];
}): LessonPlan {
  const examples = [input.noteExample, input.noteWhenToUse, input.noteMistakes]
    .filter((item): item is string => Boolean(item?.trim()))
    .slice(0, 3);
  return {
    conceptId: input.conceptId,
    objective: `Students can explain and use ${input.conceptTitle.toLowerCase()} in a small program, and say in their own words why it works.`,
    workedExamples: examples,
    practiceMissionIds: input.missionIdsForConcept.slice(0, 3),
    exitCheck: `Exit check: one ${input.conceptTitle.toLowerCase()} question from Practice, plus each student explains their answer in one line (viva style).`,
  };
}

/** Normalise code for similarity: drop comments/blank lines, collapse
 * whitespace, lowercase. Identifiers are kept — renaming everything should
 * still look similar in structure, so token shape matters too. */
export function normalizeCode(code: string): string[] {
  return code
    .split("\n")
    .map((line) => line.replace(/#.*$/, "").replace(/\/\/.*$/, "").trim().toLowerCase())
    .filter((line) => line.length > 0)
    .map((line) => line.replace(/\s+/g, " "));
}

/**
 * Line-set Jaccard similarity, 0..1. Conservative: short snippets score 0
 * so tiny starter-like code never triggers a signal.
 */
export function codeSimilarity(a: string, b: string): number {
  const linesA = new Set(normalizeCode(a));
  const linesB = new Set(normalizeCode(b));
  if (linesA.size < 4 || linesB.size < 4) return 0;
  let shared = 0;
  for (const line of linesA) if (linesB.has(line)) shared += 1;
  const union = linesA.size + linesB.size - shared;
  return union === 0 ? 0 : shared / union;
}

export const SIMILARITY_SIGNAL_THRESHOLD = 0.8;

export interface SimilaritySignal {
  aLabel: string;
  bLabel: string;
  similarityPercent: number;
}

/**
 * Gentle copy-check signal: pairs at or above the conservative threshold.
 * The UI wording is "very similar — worth a look", never a verdict.
 */
export function similaritySignals(
  submissions: readonly { label: string; code: string }[],
  threshold = SIMILARITY_SIGNAL_THRESHOLD,
): SimilaritySignal[] {
  const signals: SimilaritySignal[] = [];
  for (let i = 0; i < submissions.length; i += 1) {
    for (let j = i + 1; j < submissions.length; j += 1) {
      const similarity = codeSimilarity(submissions[i].code, submissions[j].code);
      if (similarity >= threshold) {
        signals.push({
          aLabel: submissions[i].label,
          bLabel: submissions[j].label,
          similarityPercent: Math.round(similarity * 100),
        });
      }
    }
  }
  return signals.sort((a, b) => b.similarityPercent - a.similarityPercent);
}
