import type { AssessmentResult, ConceptMastery } from "@/types/domain";

export interface LocalMasteryRecord {
  mastery: ConceptMastery[];
  assessmentResult?: AssessmentResult;
  vivaAttempts?: string[];
  /** Missions whose hidden tests the learner has passed in this browser. */
  completedMissions?: string[];
}

function storageKey(learnerId: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access local mastery.");
  return `skillpath:mastery:${learnerId}`;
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

export function readLocalMasteryRecord(learnerId: string): LocalMasteryRecord {
  const raw = window.localStorage.getItem(storageKey(learnerId));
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
}

/**
 * Code drafts are the learner's own work, kept only in this browser
 * (localStorage), keyed per learner + mission + language. Nothing is
 * uploaded; clearing site data removes them.
 */
export function codeDraftKey(learnerId: string, missionId: string, language: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access code drafts.");
  return `skillpath:draft:${learnerId}:${missionId}:${language}`;
}

export function readCodeDraft(learnerId: string, missionId: string, language: string): string | null {
  return window.localStorage.getItem(codeDraftKey(learnerId, missionId, language));
}

export function writeCodeDraft(learnerId: string, missionId: string, language: string, source: string): void {
  window.localStorage.setItem(codeDraftKey(learnerId, missionId, language), source);
}

export function clearCodeDraft(learnerId: string, missionId: string, language: string): void {
  window.localStorage.removeItem(codeDraftKey(learnerId, missionId, language));
}
