import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearCodeDraft,
  codeDraftKey,
  markMissionCompleted,
  readCodeDraft,
  readCompletedMissions,
  withCompletedMission,
  writeCodeDraft,
  writeLocalMasteryRecord,
} from "@/features/assessments/local-mastery-store";

function installLocalStorageStub() {
  const store = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    },
  });
  return store;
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
