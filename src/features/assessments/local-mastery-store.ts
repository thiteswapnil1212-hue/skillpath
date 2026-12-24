import type { AssessmentResult, ConceptMastery } from "@/types/domain";

/**
 * Sample progress shown only in the demo workspace. It must never be
 * persisted as, or read back as, a real learner record — surfaces that
 * claim "real practice" (parent report, CSV export, mastery graph)
 * exclude it via isDemoSampleMastery, including copies seeded into
 * localStorage by older builds.
 */
export const DEMO_SAMPLE_MASTERY: ConceptMastery[] = [
  { conceptId: "variables", probability: 0.85, updatedAt: "2026-12-09T00:00:00.000Z" },
  { conceptId: "conditionals", probability: 0.68, updatedAt: "2026-12-09T00:00:00.000Z" },
  { conceptId: "loops", probability: 0.72, updatedAt: "2026-12-09T00:00:00.000Z" },
  { conceptId: "arrays", probability: 0.58, updatedAt: "2026-12-09T00:00:00.000Z" },
  { conceptId: "functions", probability: 0.42, updatedAt: "2026-12-09T00:00:00.000Z" },
  { conceptId: "array-iteration", probability: 0.3, updatedAt: "2026-12-09T00:00:00.000Z" },
];

/** True only for the exact untouched demo sample above. */
export function isDemoSampleMastery(mastery: readonly ConceptMastery[]): boolean {
  return mastery.length === DEMO_SAMPLE_MASTERY.length
    && DEMO_SAMPLE_MASTERY.every((sample) => mastery.some((item) =>
      item.conceptId === sample.conceptId
      && item.probability === sample.probability
      && item.updatedAt === sample.updatedAt));
}

export interface LocalMasteryRecord {
  mastery: ConceptMastery[];
  assessmentResult?: AssessmentResult;
  vivaAttempts?: string[];
  /** Missions whose hidden tests the learner has passed in this browser. */
  completedMissions?: string[];
}

export function canonicalLocalLearnerId(learnerId: string): string {
  // ONE canonical browser learner record: guest, demo-session (a UUID
  // cookie, not a "demo-" prefix) and signed-in surfaces all read/write
  // the same local record, so mastery/counts never split across ids.
  // Server-side account data stays separate; this is browser-local only.
  if (typeof window !== "undefined") {
    try { return getOrCreateBrowserLearnerId(); } catch { return learnerId; }
  }
  return learnerId;
}

/** All localStorage keys with a prefix (empty when enumeration unsupported). */
export function localStorageKeysWithPrefix(prefix: string): string[] {
  try {
    const storage = window.localStorage as Storage & { length?: number; key?: (i: number) => string | null };
    if (typeof storage.length !== "number" || typeof storage.key !== "function") return [];
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key?.startsWith(prefix)) keys.push(key);
    }
    return keys;
  } catch { return []; }
}

/** Pure merge of two local records: latest mastery per concept wins,
 *  completions/viva union, latest assessment wins. Demo sample excluded. */
export function mergeLocalMasteryRecords(a: LocalMasteryRecord, b: LocalMasteryRecord): LocalMasteryRecord {
  const byConcept = new Map<string, ConceptMastery>();
  for (const item of [...a.mastery, ...b.mastery]) {
    const current = byConcept.get(item.conceptId);
    if (!current || (item.updatedAt ?? "") >= (current.updatedAt ?? "")) byConcept.set(item.conceptId, item);
  }
  const assessmentResult = !a.assessmentResult ? b.assessmentResult
    : !b.assessmentResult ? a.assessmentResult
    : b.assessmentResult.completedAt >= a.assessmentResult.completedAt ? b.assessmentResult : a.assessmentResult;
  return {
    mastery: [...byConcept.values()],
    ...(assessmentResult ? { assessmentResult } : {}),
    vivaAttempts: [...new Set([...(a.vivaAttempts ?? []), ...(b.vivaAttempts ?? [])])],
    completedMissions: [...new Set([...(a.completedMissions ?? []), ...(b.completedMissions ?? [])])],
  };
}
function storageKey(learnerId: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access local mastery.");
  return `skillpath:mastery:${canonicalLocalLearnerId(learnerId)}`;
}

function isConceptMastery(value: unknown): value is ConceptMastery {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.conceptId === "string"
    && typeof item.probability === "number"
    && Number.isFinite(item.probability)
    && item.probability >= 0
    && item.probability <= 1
    && (item.updatedAt === undefined || typeof item.updatedAt === "string");
}

function isAssessmentResult(value: unknown): value is AssessmentResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  return typeof result.attemptId === "string"
    && typeof result.score === "number"
    && typeof result.total === "number"
    && typeof result.completedAt === "string"
    && (result.persistence === "demo" || result.persistence === "saved")
    && Array.isArray(result.answers)
    && Array.isArray(result.mastery)
    && result.mastery.every(isConceptMastery);
}

function parseLocalMasteryRecord(raw: string | null): LocalMasteryRecord {
  if (!raw) return { mastery: [] };
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as Record<string, unknown>).mastery)) {
    throw new Error("Saved browser mastery has an invalid format.");
  }
  const record = parsed as Record<string, unknown>;
  const mastery = record.mastery;
  if (!Array.isArray(mastery) || !mastery.every(isConceptMastery)) throw new Error("Saved browser mastery has an invalid format.");

  const vivaAttempts = record.vivaAttempts;
  if (vivaAttempts !== undefined && (!Array.isArray(vivaAttempts) || !vivaAttempts.every((attempt) => typeof attempt === "string"))) {
    throw new Error("Saved browser mastery has an invalid format.");
  }

  const completedMissions = record.completedMissions;
  if (completedMissions !== undefined && (!Array.isArray(completedMissions) || !completedMissions.every((mission) => typeof mission === "string"))) {
    throw new Error("Saved browser mastery has an invalid format.");
  }

  return {
    mastery,
    ...(isAssessmentResult(record.assessmentResult) ? { assessmentResult: record.assessmentResult } : {}),
    ...(vivaAttempts ? { vivaAttempts: vivaAttempts as string[] } : {}),
    ...(completedMissions ? { completedMissions: completedMissions as string[] } : {}),
  };
}

/**
 * Reads the canonical record, migrating/merging any legacy per-id
 * records (guest UUID, demo-session UUID, signed-in id) into it so no
 * surface ever shows a split or stale copy. Legacy keys are left in
 * place (read-old, write-canonical); the merged record is persisted.
 */
export function readLocalMasteryRecord(learnerId: string): LocalMasteryRecord {
  const canonicalKey = storageKey(learnerId);
  let merged = parseLocalMasteryRecord(window.localStorage.getItem(canonicalKey));
  let migrated = false;
  for (const key of localStorageKeysWithPrefix("skillpath:mastery:")) {
    if (key === canonicalKey || key.includes(":viva:")) continue;
    try {
      const legacy = parseLocalMasteryRecord(window.localStorage.getItem(key));
      if (isDemoSampleMastery(legacy.mastery) && !legacy.assessmentResult && !(legacy.completedMissions?.length)) continue;
      const next = mergeLocalMasteryRecords(merged, legacy);
      if (JSON.stringify(next) !== JSON.stringify(merged)) { merged = next; migrated = true; }
    } catch { /* skip unreadable legacy record */ }
  }
  if (isDemoSampleMastery(merged.mastery) && !merged.assessmentResult && !(merged.completedMissions?.length)) {
    merged = { ...merged, mastery: [] };
  }
  if (migrated) {
    try { window.localStorage.setItem(canonicalKey, JSON.stringify(merged)); } catch { /* best-effort */ }
  }
  return merged;
}

export function writeLocalMasteryRecord(learnerId: string, record: LocalMasteryRecord): void {
  if (!record.mastery.every(isConceptMastery)) throw new TypeError("Invalid browser mastery values.");
  if (record.vivaAttempts?.some((attempt) => typeof attempt !== "string")) throw new TypeError("Invalid browser viva attempt records.");
  if (record.completedMissions?.some((mission) => typeof mission !== "string")) throw new TypeError("Invalid browser completed-mission records.");
  window.localStorage.setItem(storageKey(learnerId), JSON.stringify(record));
}

export function localVivaAttemptKey(learnerId: string, missionId: string): string {
  return `${storageKey(learnerId)}:viva:${missionId}`;
}

export function hasLocalVivaAttempt(learnerId: string, missionId: string): boolean {
  return window.localStorage.getItem(localVivaAttemptKey(learnerId, missionId)) === "counted";
}

export function countLocalVivaAttempt(learnerId: string, missionId: string): void {
  window.localStorage.setItem(localVivaAttemptKey(learnerId, missionId), "counted");
}

export function getOrCreateBrowserLearnerId(): string {
  const key = "skillpath:learner-id";
  const stored = window.localStorage.getItem(key);
  if (stored?.trim()) return stored;
  const learnerId = window.crypto.randomUUID();
  window.localStorage.setItem(key, learnerId);
  return learnerId;
}

/** Pure helper: returns a record with the mission marked completed (idempotent). */
export function withCompletedMission(record: LocalMasteryRecord, missionId: string): LocalMasteryRecord {
  const completed = record.completedMissions ?? [];
  if (completed.includes(missionId)) return record;
  return { ...record, completedMissions: [...completed, missionId] };
}

export function readCompletedMissions(learnerId: string): string[] {
  return readLocalMasteryRecord(learnerId).completedMissions ?? [];
}

/** Records a real hidden-test pass for this mission in this browser. */
export function markMissionCompleted(learnerId: string, missionId: string): void {
  const current = readLocalMasteryRecord(learnerId);
  const next = withCompletedMission(current, missionId);
  if (next !== current) writeLocalMasteryRecord(learnerId, next);
  // Notify same-page listeners (the arena picker) so the checkmark and
  // count update immediately on the submit result view, not after reload.
  try {
    window.dispatchEvent(new CustomEvent(MISSION_COMPLETED_EVENT, { detail: { learnerId, missionId } }));
  } catch {
    // Notification is best-effort; the record above is the source of truth.
  }
}

/**
 * Code drafts are the learner's own work, kept only in this browser
 * (localStorage), keyed per learner + mission + language. Nothing is
 * uploaded; clearing site data removes them.
 */
export function codeDraftKey(learnerId: string, missionId: string, language: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access code drafts.");
  return `skillpath:draft:${canonicalLocalLearnerId(learnerId)}:${missionId}:${language}`;
}

export function readCodeDraft(learnerId: string, missionId: string, language: string): string | null {
  const canonical = window.localStorage.getItem(codeDraftKey(learnerId, missionId, language));
  if (canonical !== null) return canonical;
  for (const key of localStorageKeysWithPrefix("skillpath:draft:")) {
    if (key.endsWith(`:${missionId}:${language}`)) {
      const legacy = window.localStorage.getItem(key);
      if (legacy !== null) { try { writeCodeDraft(learnerId, missionId, language, legacy); } catch { /* best-effort */ } return legacy; }
    }
  }
  return null;
}

export function writeCodeDraft(learnerId: string, missionId: string, language: string, source: string): void {
  window.localStorage.setItem(codeDraftKey(learnerId, missionId, language), source);
}

export function clearCodeDraft(learnerId: string, missionId: string, language: string): void {
  window.localStorage.removeItem(codeDraftKey(learnerId, missionId, language));
}

/** Fired on window when a mission completion is recorded, so the arena
 * picker can show the checkmark immediately instead of after a reload. */
export const MISSION_COMPLETED_EVENT = "skillpath:mission-completed";

/**
 * Arena preferences (selected language + editor settings) are the learner's
 * own choices, kept only in this browser, keyed per learner like drafts.
 */
export type ArenaLanguage = "typescript" | "javascript" | "python";

const ARENA_LANGUAGES: readonly ArenaLanguage[] = ["typescript", "javascript", "python"];

export function isArenaLanguage(value: unknown): value is ArenaLanguage {
  return typeof value === "string" && (ARENA_LANGUAGES as readonly string[]).includes(value);
}

export function arenaLanguageKey(learnerId: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access arena preferences.");
  return `skillpath:arena-language:${canonicalLocalLearnerId(learnerId)}`;
}

export function readArenaLanguage(learnerId: string): ArenaLanguage | null {
  const stored = window.localStorage.getItem(arenaLanguageKey(learnerId));
  if (isArenaLanguage(stored)) return stored;
  for (const key of localStorageKeysWithPrefix("skillpath:arena-language:")) {
    const legacy = window.localStorage.getItem(key);
    if (isArenaLanguage(legacy)) { try { writeArenaLanguage(learnerId, legacy); } catch { /* best-effort */ } return legacy; }
  }
  return null;
}

export function writeArenaLanguage(learnerId: string, language: ArenaLanguage): void {
  window.localStorage.setItem(arenaLanguageKey(learnerId), language);
}

export interface EditorSettings {
  fontSize: number;
  theme: "vs-dark" | "vs" | "hc-black";
  tabSize: number;
}

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = { fontSize: 13, theme: "vs-dark", tabSize: 2 };

const EDITOR_FONT_SIZES = [12, 13, 14, 16];
const EDITOR_THEMES: readonly EditorSettings["theme"][] = ["vs-dark", "vs", "hc-black"];
const EDITOR_TAB_SIZES = [2, 4];

/** Pure validation: anything unrecognised falls back to the default. */
export function normalizeEditorSettings(value: unknown): EditorSettings {
  if (!value || typeof value !== "object") return { ...DEFAULT_EDITOR_SETTINGS };
  const item = value as Record<string, unknown>;
  return {
    fontSize: typeof item.fontSize === "number" && EDITOR_FONT_SIZES.includes(item.fontSize) ? item.fontSize : DEFAULT_EDITOR_SETTINGS.fontSize,
    theme: typeof item.theme === "string" && (EDITOR_THEMES as readonly string[]).includes(item.theme) ? item.theme as EditorSettings["theme"] : DEFAULT_EDITOR_SETTINGS.theme,
    tabSize: typeof item.tabSize === "number" && EDITOR_TAB_SIZES.includes(item.tabSize) ? item.tabSize : DEFAULT_EDITOR_SETTINGS.tabSize,
  };
}

export function editorSettingsKey(learnerId: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access arena preferences.");
  return `skillpath:editor-settings:${canonicalLocalLearnerId(learnerId)}`;
}

export function readEditorSettings(learnerId: string): EditorSettings {
  try {
    const raw = window.localStorage.getItem(editorSettingsKey(learnerId));
    return normalizeEditorSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return { ...DEFAULT_EDITOR_SETTINGS };
  }
}

export function writeEditorSettings(learnerId: string, settings: EditorSettings): void {
  window.localStorage.setItem(editorSettingsKey(learnerId), JSON.stringify(normalizeEditorSettings(settings)));
}

/**
 * Real local practice time (F43): seconds between opening a mission and
 * submitting, recorded in this browser only. Each session slice is capped
 * at 30 minutes so a tab left open overnight cannot inflate the total, and
 * slices under 5 seconds are ignored as accidental submits. Nothing is
 * seeded — a fresh browser honestly reads 0.
 */
export const MAX_PRACTICE_SESSION_SECONDS = 30 * 60;

export function practiceSecondsBetween(startedAtMs: number, endedAtMs: number): number {
  const seconds = Math.floor((endedAtMs - startedAtMs) / 1000);
  if (!Number.isFinite(seconds) || seconds < 5) return 0;
  return Math.min(seconds, MAX_PRACTICE_SESSION_SECONDS);
}

export function practiceTimeKey(learnerId: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access practice time.");
  return `skillpath:practice:${canonicalLocalLearnerId(learnerId)}`;
}

export function readPracticeSeconds(learnerId: string): number {
  try {
    const raw = window.localStorage.getItem(practiceTimeKey(learnerId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object") return 0;
    const total = (parsed as Record<string, unknown>).totalSeconds;
    return typeof total === "number" && Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  } catch {
    return 0;
  }
}

/** Adds one capped session slice; returns the new honest total. */
export function recordPracticeSeconds(learnerId: string, seconds: number): number {
  const slice = Math.min(Math.max(Math.floor(seconds), 0), MAX_PRACTICE_SESSION_SECONDS);
  const total = readPracticeSeconds(learnerId) + slice;
  window.localStorage.setItem(practiceTimeKey(learnerId), JSON.stringify({ totalSeconds: total }));
  return total;
}
