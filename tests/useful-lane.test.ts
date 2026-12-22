import { describe, expect, it } from "vitest";
import { ARENA_MISSION_DETAILS, LEARNING_MISSIONS } from "@/data/learning";
import { ARENA_MISSION_IDS, getMissionHiddenTests } from "@/features/code-execution/mission-tests";
import { MISSION_CONCEPTS } from "@/features/code-execution/mastery";
import { getMissionHints } from "@/features/code-execution/mission-hints";
import { traceSampleCall } from "@/features/code-execution/trace";
import {
  CHECK_IN_BANK_SIZE,
  CHECK_IN_QUESTIONS_PER_CONCEPT,
  getPublicQuestions,
} from "@/features/assessments/question-bank";
import {
  ONBOARDING_STEPS,
  markOnboardingSeen,
  readOnboardingSeen,
  shouldShowOnboarding,
} from "@/features/onboarding/first-visit";

describe("30-mission catalogue completeness", () => {
  it("has 30 missions spread across all six concepts", () => {
    expect(LEARNING_MISSIONS).toHaveLength(30);
    const perConcept = new Map<string, number>();
    for (const mission of LEARNING_MISSIONS) {
      perConcept.set(mission.conceptId, (perConcept.get(mission.conceptId) ?? 0) + 1);
    }
    expect([...perConcept.keys()].sort()).toEqual([
      "array-iteration",
      "arrays",
      "conditionals",
      "functions",
      "loops",
      "variables",
    ]);
    for (const count of perConcept.values()) expect(count).toBeGreaterThanOrEqual(3);
  });

  it("every mission plugs into arena, mastery, hints, and trace", () => {
    for (const mission of LEARNING_MISSIONS) {
      const detail = ARENA_MISSION_DETAILS[mission.id];
      expect(detail, `missing arena detail for ${mission.id}`).toBeDefined();
      expect(detail.starterCode.typescript).toContain(detail.functionName.typescript);
      expect(detail.starterCode.javascript).toContain(detail.functionName.javascript);
      expect(detail.starterCode.python).toContain(detail.functionName.python);
      expect(MISSION_CONCEPTS[mission.id], `missing mastery mapping for ${mission.id}`).toBeDefined();
      expect(getMissionHints(mission.id), `missing hints for ${mission.id}`).not.toBeNull();
      expect(traceSampleCall(mission.id), `missing trace sample for ${mission.id}`).not.toBeNull();
      expect(ARENA_MISSION_IDS).toContain(mission.id);
    }
  });

  it("every mission except the countdown harness has 5 hidden tests", () => {
    for (const mission of LEARNING_MISSIONS) {
      if (mission.id === "loop-count") continue;
      const tests = getMissionHiddenTests(mission.id);
      expect(tests, `missing hidden tests for ${mission.id}`).not.toBeNull();
      expect(tests!.cases).toHaveLength(5);
      const detail = ARENA_MISSION_DETAILS[mission.id];
      expect(tests!.functionName).toEqual(detail.functionName);
    }
  });
});

describe("check-in bank depth", () => {
  it("holds 30 questions and serves 12 without answer keys", () => {
    expect(CHECK_IN_BANK_SIZE).toBe(30);
    const served = getPublicQuestions(() => 0.5);
    expect(served).toHaveLength(6 * CHECK_IN_QUESTIONS_PER_CONCEPT);
    for (const question of served) {
      expect(question).not.toHaveProperty("correctChoiceId");
      expect(question.choices).toHaveLength(4);
    }
    const concepts = new Set(served.map((question) => question.conceptId));
    expect(concepts.size).toBe(6);
  });

  it("retakes can draw different questions", () => {
    const first = getPublicQuestions(() => 0).map((question) => question.id);
    const second = getPublicQuestions(() => 0.99).map((question) => question.id);
    expect(first).not.toEqual(second);
  });
});

describe("first-visit onboarding", () => {
  it("shows only when never seen", () => {
    expect(shouldShowOnboarding(null)).toBe(true);
    expect(shouldShowOnboarding("1")).toBe(false);
  });

  it("marks seen once and stays seen", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    };
    expect(readOnboardingSeen(storage)).toBe(false);
    markOnboardingSeen(storage);
    expect(readOnboardingSeen(storage)).toBe(true);
  });

  it("has three steps pointing at real routes", () => {
    expect(ONBOARDING_STEPS).toHaveLength(3);
    expect(ONBOARDING_STEPS.map((step) => step.href)).toEqual(["/learn", "/assessment", "/arena"]);
  });
});
