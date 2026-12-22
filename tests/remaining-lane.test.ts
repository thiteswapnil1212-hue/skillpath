import { describe, expect, it } from "vitest";
import { getPracticeQuestions } from "@/features/assessments/question-bank";
import { conceptBreakdown, formatCountdown, pickMockMissions } from "@/features/assessments/practice-test";
import { withBookmarkToggled, type Bookmark } from "@/features/assessments/bookmarks";
import { MAX_ATTEMPT_RECORDS, withAttempt, type AttemptRecord } from "@/features/assessments/solution-history";
import { withMasterySnapshot } from "@/components/student/mastery-graph";
import { buildProgressCsv, csvCell } from "@/components/student/export-progress";

const seeded = () => {
  let seed = 42;
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
};

describe("custom practice draw", () => {
  it("draws only chosen concepts, capped at the bank", () => {
    const questions = getPracticeQuestions(["loops"], 12, seeded());
    expect(questions.length).toBeGreaterThan(0);
    expect(questions.length).toBeLessThanOrEqual(5);
    expect(questions.every((question) => question.conceptId === "loops")).toBe(true);
  });

  it("never exposes answer keys in public questions", () => {
    const questions = getPracticeQuestions(["loops", "arrays"], 6, seeded());
    for (const question of questions) {
      expect(question).not.toHaveProperty("correctChoiceId");
    }
  });

  it("empty concept choice draws nothing", () => {
    expect(getPracticeQuestions([], 12, seeded())).toEqual([]);
  });
});

describe("mock test helpers", () => {
  it("formats the countdown honestly", () => {
    expect(formatCountdown(20 * 60)).toBe("20:00");
    expect(formatCountdown(61)).toBe("1:01");
    expect(formatCountdown(-5)).toBe("0:00");
  });

  it("picks distinct missions", () => {
    const missions = Array.from({ length: 30 }, (_, index) => ({ id: `m${index}` }));
    const picked = pickMockMissions(missions, seeded());
    expect(picked).toHaveLength(3);
    expect(new Set(picked.map((mission) => mission.id)).size).toBe(3);
  });

  it("breaks results down per concept", () => {
    const questions = [
      { id: "q1", prompt: "", choices: [], conceptId: "loops" },
      { id: "q2", prompt: "", choices: [], conceptId: "loops" },
      { id: "q3", prompt: "", choices: [], conceptId: "arrays" },
    ];
    const results = [
      { questionId: "q1", correct: true, correctChoiceId: "a", explanation: "" },
      { questionId: "q2", correct: false, correctChoiceId: "a", explanation: "" },
      { questionId: "q3", correct: true, correctChoiceId: "a", explanation: "" },
    ];
    expect(conceptBreakdown(questions, results)).toEqual([
      { conceptId: "arrays", correct: 1, total: 1 },
      { conceptId: "loops", correct: 1, total: 2 },
    ]);
  });
});

describe("bookmarks", () => {
  const bookmark: Bookmark = { kind: "mission", id: "loop-count", title: "Count it down", href: "/arena?mission=loop-count", savedAt: "2026-12-22T00:00:00.000Z" };

  it("toggles on and off without duplicates", () => {
    const added = withBookmarkToggled([], bookmark);
    expect(added).toEqual([bookmark]);
    expect(withBookmarkToggled(added, bookmark)).toEqual([]);
  });

  it("same id in another kind is a different bookmark", () => {
    const concept: Bookmark = { ...bookmark, kind: "concept", id: "loops" };
    expect(withBookmarkToggled([bookmark], concept)).toHaveLength(2);
  });
});

describe("attempt history cap", () => {
  it("keeps only the newest records", () => {
    const attempt = (index: number): AttemptRecord => ({
      missionId: "loop-count", at: `2026-12-22T00:00:${String(index % 60).padStart(2, "0")}.000Z`,
      language: "python", passed: index, total: 5, hintLevel: null,
    });
    let list: AttemptRecord[] = [];
    for (let index = 0; index < MAX_ATTEMPT_RECORDS + 10; index += 1) list = withAttempt(list, attempt(index));
    expect(list).toHaveLength(MAX_ATTEMPT_RECORDS);
    expect(list[list.length - 1].passed).toBe(MAX_ATTEMPT_RECORDS + 9);
  });
});

describe("mastery snapshot dedupe", () => {
  it("does not append an unchanged snapshot", () => {
    const mastery = [{ conceptId: "loops", probability: 0.5 }];
    const first = withMasterySnapshot([], mastery, new Date("2026-12-22T00:00:00Z"));
    expect(first).toHaveLength(1);
    expect(withMasterySnapshot(first, mastery, new Date("2026-12-23T00:00:00Z"))).toHaveLength(1);
    const changed = withMasterySnapshot(first, [{ conceptId: "loops", probability: 0.7 }], new Date("2026-12-23T00:00:00Z"));
    expect(changed).toHaveLength(2);
  });

  it("empty mastery records nothing", () => {
    expect(withMasterySnapshot([], [], new Date())).toEqual([]);
  });
});

describe("CSV export", () => {
  it("escapes commas, quotes and newlines", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
  });

  it("labels mastery as an estimate, never marks", () => {
    const csv = buildProgressCsv({
      mastery: [{ conceptId: "loops", probability: 0.65 }],
      completedMissionIds: [],
      attempts: [],
      mockTests: [],
      practiceSeconds: 0,
    });
    expect(csv).toContain("mastery_estimate_percent");
    expect(csv).toContain("estimate, not exam marks");
    expect(csv).toContain("Loops,65");
  });
});
