import { describe, expect, it } from "vitest";
import { getUnmetPrerequisites, isConceptEligible } from "@/features/adaptive-learning/concept-graph";
import { updateMastery } from "@/features/adaptive-learning/bkt";
import { recommendNextMission, selectNextMission } from "@/features/adaptive-learning/missions";
import { LEARNING_CONFIG } from "@/config/learning";
import { LEARNING_MISSIONS } from "@/data/learning";
import { getPublicQuestions, scoreAssessment } from "@/features/assessments/question-bank";

describe("concept prerequisites", () => {
  it("reports unmet prerequisites and opens a concept when they are mastered", () => {
    expect(getUnmetPrerequisites("array-iteration", { arrays: 0.8, loops: 0.4 })).toEqual(["loops"]);
    expect(isConceptEligible("array-iteration", { arrays: 0.8, loops: 0.7 })).toBe(true);
    expect(isConceptEligible("loops", { variables: 0.8, conditionals: 0.64 })).toBe(false);
    expect(isConceptEligible("unknown", {})).toBe(false);
  });
});

describe("BKT mastery updates", () => {
  it("increases mastery after a correct response and decreases it after an incorrect one", () => {
    const prior = 0.5;
    expect(updateMastery(prior, true, LEARNING_CONFIG.bkt)).toBeGreaterThan(prior);
    expect(updateMastery(prior, false, LEARNING_CONFIG.bkt)).toBeLessThan(prior);
  });

  it("rejects invalid probability inputs", () => {
    expect(() => updateMastery(1.2, true, LEARNING_CONFIG.bkt)).toThrow(RangeError);
  });

  it("updates assessment mastery in opposite directions for correct and incorrect attempts", () => {
    const correctAttempt = scoreAssessment([
      { questionId: "variables-1", choiceId: "c" },
      { questionId: "conditionals-1", choiceId: "a" },
      { questionId: "loops-1", choiceId: "b" },
    ]);
    const incorrectAttempt = scoreAssessment([
      { questionId: "variables-1", choiceId: "a" },
      { questionId: "conditionals-1", choiceId: "b" },
      { questionId: "loops-1", choiceId: "a" },
    ], correctAttempt.mastery);

    for (const conceptId of ["variables", "conditionals", "loops"]) {
      const afterCorrect = correctAttempt.mastery.find((item) => item.conceptId === conceptId)!.probability;
      const afterIncorrect = incorrectAttempt.mastery.find((item) => item.conceptId === conceptId)!.probability;
      expect(afterCorrect).toBeGreaterThan(LEARNING_CONFIG.bkt.initialMastery);
      expect(afterIncorrect).toBeLessThan(afterCorrect);
    }
  });
});

describe("mission selector", () => {
  it("chooses a mission for an eligible weak concept and follows unmet prerequisites", () => {
    const mastery = { variables: 0.9, conditionals: 0.75, loops: 0.3, arrays: 0.54, functions: 0.8, "array-iteration": 0.1 };
    expect(selectNextMission(LEARNING_MISSIONS, mastery)?.mission.id).toBe("loop-count");
    expect(selectNextMission(LEARNING_MISSIONS, { ...mastery, loops: 0.75, functions: 0.8 })?.mission.id).toBe("array-basics");
    expect(selectNextMission(LEARNING_MISSIONS, { variables: 0.2 })?.mission.conceptId).toBe("variables");
  });

  it("returns null when there are no missions", () => {
    expect(selectNextMission([], {})).toBeNull();
  });
});

describe("check-in bank", () => {
  it("serves two questions per concept across all six concepts, without answer keys", () => {
    const questions = getPublicQuestions(() => 0);
    expect(questions).toHaveLength(12);
    const perConcept = new Map<string, number>();
    for (const question of questions) {
      perConcept.set(question.conceptId, (perConcept.get(question.conceptId) ?? 0) + 1);
      expect(question).not.toHaveProperty("correctChoiceId");
      expect(question.difficulty).toBeDefined();
    }
    expect([...perConcept.keys()].sort()).toEqual(
      ["array-iteration", "arrays", "conditionals", "functions", "loops", "variables"],
    );
    expect([...perConcept.values()]).toEqual([2, 2, 2, 2, 2, 2]);
  });

  it("a perfect check-in honestly reaches the prerequisite threshold for every concept", () => {
    // Two correct answers per concept (the served check-in size) must be
    // enough to unlock downstream concepts; one correct answer alone
    // reaches only ~0.60, below the 0.65 bar.
    const correct: Record<string, string> = {
      "variables-1": "c", "variables-2": "a",
      "conditionals-1": "a", "conditionals-2": "b",
      "loops-1": "b", "loops-2": "c",
      "arrays-1": "b", "arrays-2": "c",
      "functions-1": "c", "functions-2": "b",
      "array-iteration-1": "c", "array-iteration-2": "b",
    };
    const result = scoreAssessment(
      Object.entries(correct).map(([questionId, choiceId]) => ({ questionId, choiceId })),
    );
    expect(result.score).toBe(12);
    for (const item of result.mastery) {
      expect(item.probability).toBeGreaterThanOrEqual(LEARNING_CONFIG.masteryThreshold);
    }
    const mastery = Object.fromEntries(result.mastery.map((item) => [item.conceptId, item.probability]));
    expect(isConceptEligible("array-iteration", mastery, LEARNING_CONFIG.masteryThreshold)).toBe(true);
  });

  it("rejects answers that do not match bank questions", () => {
    expect(() => scoreAssessment([{ questionId: "nope-1", choiceId: "a" }])).toThrow(TypeError);
    expect(() => scoreAssessment([])).toThrow(TypeError);
  });
});

describe("recommendation engine", () => {
  it("reports all-mastered instead of recommending forever", () => {
    const mastery = { variables: 0.9, conditionals: 0.8, loops: 0.75, arrays: 0.7, functions: 0.85, "array-iteration": 0.66 };
    expect(recommendNextMission(LEARNING_MISSIONS, mastery)).toEqual({ kind: "all-mastered" });
    expect(selectNextMission(LEARNING_MISSIONS, mastery)).toBeNull();
  });

  it("prefers easier, shorter missions within the weakest concept", () => {
    const mastery = { variables: 0.9, conditionals: 0.75, loops: 0.3, arrays: 0.54, functions: 0.8, "array-iteration": 0.1 };
    // loop-count is the starter loops mission; completing it moves to the
    // shortest developing loops mission.
    expect(selectNextMission(LEARNING_MISSIONS, mastery, 0.65, ["loop-count"])?.mission.id).toBe("count-vowels");
  });

  it("returns none for an empty mission list", () => {
    expect(recommendNextMission([], {})).toEqual({ kind: "none" });
  });
});
