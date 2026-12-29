import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  arenaLanguageKey,
  clearCodeDraft,
  codeDraftKey,
  DEFAULT_EDITOR_SETTINGS,
  isArenaLanguage,
  markMissionCompleted,
  MISSION_COMPLETED_EVENT,
  normalizeEditorSettings,
  readArenaLanguage,
  readCodeDraft,
  readCompletedMissions,
  readEditorSettings,
  withCompletedMission,
  writeArenaLanguage,
  writeCodeDraft,
  writeEditorSettings,
  writeLocalMasteryRecord,
} from "@/features/assessments/local-mastery-store";

function installLocalStorageStub() {
  const store = new Map<string, string>();
  const dispatched: unknown[] = [];
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    },
    dispatchEvent: (event: unknown) => { dispatched.push(event); return true; },
  });
  return { store, dispatched };
}

describe("mission completion record", () => {
  beforeEach(() => { installLocalStorageStub(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("starts empty — nothing is seeded", () => {
    expect(readCompletedMissions("learner-1")).toEqual([]);
  });

  it("records a passed mission once, idempotently", () => {
    writeLocalMasteryRecord("learner-1", { mastery: [] });
    markMissionCompleted("learner-1", "factorial");
    markMissionCompleted("learner-1", "factorial");
    markMissionCompleted("learner-1", "array-walk");
    expect(readCompletedMissions("learner-1")).toEqual(["factorial", "array-walk"]);
  });

  it("keeps completion separate per learner", () => {
    writeLocalMasteryRecord("learner-1", { mastery: [] });
    writeLocalMasteryRecord("learner-2", { mastery: [] });
    markMissionCompleted("learner-1", "factorial");
    expect(readCompletedMissions("learner-2")).toEqual([]);
  });

  it("withCompletedMission is pure and preserves the rest of the record", () => {
    const record = { mastery: [], vivaAttempts: ["loop-count"] };
    const next = withCompletedMission(record, "fizzbuzz");
    expect(next.completedMissions).toEqual(["fizzbuzz"]);
    expect(next.vivaAttempts).toEqual(["loop-count"]);
    expect(record).not.toHaveProperty("completedMissions");
    expect(withCompletedMission(next, "fizzbuzz")).toBe(next);
  });
});

describe("code draft autosave", () => {
  beforeEach(() => { installLocalStorageStub(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("keys drafts per learner, mission, and language", () => {
    expect(codeDraftKey("learner-1", "factorial", "python")).toBe("skillpath:draft:learner-1:factorial:python");
    expect(codeDraftKey("learner-1", "factorial", "javascript")).not.toBe(codeDraftKey("learner-1", "factorial", "python"));
    expect(codeDraftKey("learner-2", "factorial", "python")).not.toBe(codeDraftKey("learner-1", "factorial", "python"));
  });

  it("round-trips, overwrites, and clears a draft", () => {
    expect(readCodeDraft("learner-1", "factorial", "python")).toBeNull();
    writeCodeDraft("learner-1", "factorial", "python", "def factorial(n):\n    return 1");
    expect(readCodeDraft("learner-1", "factorial", "python")).toContain("return 1");
    writeCodeDraft("learner-1", "factorial", "python", "def factorial(n):\n    return n");
    expect(readCodeDraft("learner-1", "factorial", "python")).toContain("return n");
    clearCodeDraft("learner-1", "factorial", "python");
    expect(readCodeDraft("learner-1", "factorial", "python")).toBeNull();
  });

  it("does not leak drafts across languages or missions", () => {
    writeCodeDraft("learner-1", "factorial", "python", "python draft");
    expect(readCodeDraft("learner-1", "factorial", "javascript")).toBeNull();
    expect(readCodeDraft("learner-1", "fizzbuzz", "python")).toBeNull();
  });
});

describe("arena preferences", () => {
  beforeEach(() => { installLocalStorageStub(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("persists the selected language per learner", () => {
    expect(readArenaLanguage("learner-1")).toBeNull();
    writeArenaLanguage("learner-1", "python");
    expect(readArenaLanguage("learner-1")).toBe("python");
    expect(readArenaLanguage("learner-2")).toBeNull();
    expect(arenaLanguageKey("learner-1")).toBe("skillpath:arena-language:learner-1");
  });

  it("rejects unknown stored languages", () => {
    expect(isArenaLanguage("python")).toBe(true);
    expect(isArenaLanguage("rust")).toBe(false);
    expect(isArenaLanguage("typescript")).toBe(false);
    expect(isArenaLanguage(null)).toBe(false);
  });

  it("round-trips editor settings and falls back on invalid values", () => {
    expect(readEditorSettings("learner-1")).toEqual(DEFAULT_EDITOR_SETTINGS);
    writeEditorSettings("learner-1", { fontSize: 16, theme: "hc-black", tabSize: 4 });
    expect(readEditorSettings("learner-1")).toEqual({ fontSize: 16, theme: "hc-black", tabSize: 4 });
    expect(normalizeEditorSettings({ fontSize: 99, theme: "neon", tabSize: 3 })).toEqual(DEFAULT_EDITOR_SETTINGS);
    expect(normalizeEditorSettings("junk")).toEqual(DEFAULT_EDITOR_SETTINGS);
  });

  it("notifies listeners immediately when a mission completes", () => {
    const { dispatched } = installLocalStorageStub();
    writeLocalMasteryRecord("learner-1", { mastery: [] });
    markMissionCompleted("learner-1", "factorial");
    expect(dispatched).toHaveLength(1);
    expect((dispatched[0] as Event).type).toBe(MISSION_COMPLETED_EVENT);
  });
});
