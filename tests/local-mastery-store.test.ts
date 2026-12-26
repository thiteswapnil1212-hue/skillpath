import { afterEach, describe, expect, it, vi } from "vitest";
import { scoreAssessment } from "@/features/assessments/question-bank";
import { countLocalVivaAttempt, hasLocalVivaAttempt, mergeLocalMasteryRecords, readCodeDraft, readLocalMasteryRecord, resolveLocalLearnerId, writeCodeDraft, writeLocalMasteryRecord } from "@/features/assessments/local-mastery-store";
import { selectNextMission } from "@/features/adaptive-learning";
import { LEARNING_MISSIONS } from "@/data/learning";

function makeStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

describe("browser mastery persistence", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("retains the numeric assessment score and BKT concept values across reads", () => {
    vi.stubGlobal("window", { localStorage: makeStorage() });
    const learnerId = "learner-demo-1";
    const result = scoreAssessment([
      { questionId: "variables-1", choiceId: "c" },
      { questionId: "conditionals-1", choiceId: "a" },
      { questionId: "loops-1", choiceId: "b" },
    ]);

    writeLocalMasteryRecord(learnerId, { mastery: result.mastery, assessmentResult: { ...result, persistence: "saved" } });
    const restored = readLocalMasteryRecord(learnerId);

    expect(restored.assessmentResult?.score).toBe(3);
    expect(restored.assessmentResult?.total).toBe(3);
    expect(restored.mastery.map((item) => item.conceptId)).toEqual(["variables", "conditionals", "loops"]);
    expect(restored.mastery.every((item) => item.probability > 0)).toBe(true);
  });

  it("counts a local viva attempt once and selects the weakest unlocked mission", () => {
    const storage = makeStorage();
    vi.stubGlobal("window", { localStorage: storage });
    const learnerId = "learner-demo-2";
    expect(hasLocalVivaAttempt(learnerId, "countdown")).toBe(false);
    countLocalVivaAttempt(learnerId, "countdown");
    expect(hasLocalVivaAttempt(learnerId, "countdown")).toBe(true);

    const mission = selectNextMission(LEARNING_MISSIONS, {
      variables: 0.8,
      conditionals: 0.7,
      loops: 0.6,
      arrays: 0.2,
      functions: 0.4,
      "array-iteration": 0,
    });
    expect(mission?.mission.id).toBe("array-basics");
  });

  it("preserves saved viva attempt records when reading a local mastery record", () => {
    const storage = makeStorage();
    vi.stubGlobal("window", { localStorage: storage });
    const learnerId = "learner-demo-3";
    const mastery = [{ conceptId: "variables", probability: 0.7 }];
    writeLocalMasteryRecord(learnerId, { mastery, vivaAttempts: ["countdown"] });

    expect(readLocalMasteryRecord(learnerId).vivaAttempts).toEqual(["countdown"]);
  });
});

describe("canonical record merge (consistency)", () => {
  it("merges legacy records: latest mastery, union completions, latest assessment", () => {
    const merged = mergeLocalMasteryRecords(
      { mastery: [{ conceptId: "loops", probability: 0.57, updatedAt: "2026-12-24T00:00:00.000Z" }], completedMissions: ["loop-count"] },
      { mastery: [{ conceptId: "loops", probability: 0.89, updatedAt: "2026-12-23T00:00:00.000Z" }, { conceptId: "arrays", probability: 0.89, updatedAt: "2026-12-24T00:00:00.000Z" }], completedMissions: ["array-sum"] },
    );
    expect(merged.mastery.find((item) => item.conceptId === "loops")?.probability).toBe(0.57);
    expect(merged.mastery.find((item) => item.conceptId === "arrays")?.probability).toBe(0.89);
    expect(merged.completedMissions?.sort()).toEqual(["array-sum", "loop-count"]);
  });
});

describe("account isolation (local records)", () => {
  it("a new account never reads another identity's mastery, completions or drafts", () => {
    vi.stubGlobal("window", { localStorage: makeStorage() });
    vi.stubGlobal("document", { cookie: "" });
    writeLocalMasteryRecord("account-a", {
      mastery: [{ conceptId: "loops", probability: 1 }],
      completedMissions: ["loop-count"],
    });
    writeCodeDraft("account-a", "loop-count", "python", "secret draft");
    const fresh = readLocalMasteryRecord("account-b");
    expect(fresh.mastery).toEqual([]);
    expect(fresh.completedMissions ?? []).toEqual([]);
    expect(readCodeDraft("account-b", "loop-count", "python")).toBeNull();
    expect(readLocalMasteryRecord("account-a").mastery).toHaveLength(1);
  });

  it("resolveLocalLearnerId prefers explicit id, then identity cookie", () => {
    vi.stubGlobal("window", { localStorage: makeStorage(), crypto: { randomUUID: () => "guest-id-1234" } });
    vi.stubGlobal("document", { cookie: "skillpath_identity=account-b" });
    expect(resolveLocalLearnerId("account-a")).toBe("account-a");
    expect(resolveLocalLearnerId()).toBe("account-b");
    expect(resolveLocalLearnerId(null)).toBe("account-b");
  });
});
