import { describe, expect, it } from "vitest";
import { ARENA_MISSION_DETAILS, LEARNING_MISSIONS } from "@/data/learning";
import { getMissionHints, hintTextForLevel, MISSION_HINTS } from "@/features/code-execution/mission-hints";
import { withHintLevel } from "@/features/assessments/hint-usage";

describe("mission hint ladder content", () => {
  it("covers every learning mission with all three levels", () => {
    expect(LEARNING_MISSIONS).toHaveLength(15);
    for (const mission of LEARNING_MISSIONS) {
      const ladder = getMissionHints(mission.id);
      expect(ladder, `missing hints for ${mission.id}`).not.toBeNull();
      expect(ladder!.nudge.length).toBeGreaterThan(30);
      expect(ladder!.approach.length).toBeGreaterThan(60);
      expect(ladder!.workedExample.length).toBeGreaterThan(60);
    }
  });

  it("has no hints for missions that do not exist", () => {
    for (const missionId of Object.keys(MISSION_HINTS)) {
      expect(ARENA_MISSION_DETAILS[missionId], `hints for unknown mission ${missionId}`).toBeDefined();
    }
    expect(getMissionHints("not-a-mission")).toBeNull();
  });

  it("levels grow more specific and never repeat the public example verbatim", () => {
    for (const mission of LEARNING_MISSIONS) {
      const ladder = getMissionHints(mission.id)!;
      const texts = [ladder.nudge, ladder.approach, ladder.workedExample];
      expect(new Set(texts).size).toBe(3);
      const example = ARENA_MISSION_DETAILS[mission.id].example;
      for (const text of texts) {
        expect(text).not.toContain(example);
      }
    }
  });

  it("hintTextForLevel returns the matching level", () => {
    const ladder = getMissionHints("loop-count")!;
    expect(hintTextForLevel(ladder, 1)).toBe(ladder.nudge);
    expect(hintTextForLevel(ladder, 2)).toBe(ladder.approach);
    expect(hintTextForLevel(ladder, 3)).toBe(ladder.workedExample);
  });
});

describe("hint usage record", () => {
  it("only ever raises the recorded level", () => {
    expect(withHintLevel({}, "loop-count", 1)).toEqual({ "loop-count": 1 });
    expect(withHintLevel({ "loop-count": 2 }, "loop-count", 1)).toEqual({ "loop-count": 2 });
    expect(withHintLevel({ "loop-count": 2 }, "loop-count", 3)).toEqual({ "loop-count": 3 });
    expect(withHintLevel({ "loop-count": 3 }, "array-sum", 1)).toEqual({ "loop-count": 3, "array-sum": 1 });
  });
});
