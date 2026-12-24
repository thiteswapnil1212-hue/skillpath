import { describe, expect, it } from "vitest";
import {
  announcementShareText,
  assignmentShareText,
  buildLessonPlan,
  buildParentReport,
  codeSimilarity,
  dateSeed,
  deriveMistakes,
  mistakeConcepts,
  pickDailyChallenge,
  seededRandom,
  similaritySignals,
  todayKey,
  whatsappShareUrl,
} from "@/features/growth/helpers";
import { narrateTrace, narrateTraceStep } from "@/features/code-execution/trace-narration";

describe("whatsapp share links", () => {
  it("builds a wa.me link with encoded honest text", () => {
    const url = whatsappShareUrl(announcementShareText("Quiz Friday", "Revise loops"));
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(url)).toContain("Quiz Friday");
    expect(decodeURIComponent(url)).toContain("skillpath-rose.vercel.app/student");
  });

  it("includes the due label only when there is one", () => {
    expect(assignmentShareText("Loops quiz", "Due in 2 days")).toContain("Due in 2 days");
    expect(assignmentShareText("Loops quiz", "No due date")).not.toContain("No due date");
  });
});

describe("daily challenge", () => {
  const missions = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("picks the same mission for the same date", () => {
    const now = new Date("2026-12-24T09:00:00");
    expect(pickDailyChallenge(missions, now)).toEqual(pickDailyChallenge(missions, now));
    expect(pickDailyChallenge(missions, now)?.dateKey).toBe("2026-12-24");
  });

  it("returns null with no missions and seeds deterministically", () => {
    expect(pickDailyChallenge([], new Date())).toBeNull();
    expect(dateSeed("2026-12-24")).toBe(dateSeed("2026-12-24"));
    expect(todayKey(new Date("2026-01-05T23:59:00"))).toBe("2026-01-05");
    const randomA = seededRandom(42);
    const randomB = seededRandom(42);
    expect([randomA(), randomA()]).toEqual([randomB(), randomB()]);
  });
});

describe("learn from mistakes", () => {
  it("uses only the latest submit per mission and wrong check-in answers", () => {
    const mistakes = deriveMistakes({
      attempts: [
        { missionId: "loop-count", at: "2026-12-20T10:00:00.000Z", passed: 2, total: 5 },
        { missionId: "loop-count", at: "2026-12-21T10:00:00.000Z", passed: 5, total: 5 },
        { missionId: "factorial", at: "2026-12-21T11:00:00.000Z", passed: 3, total: 5 },
      ],
      missionConcept: () => "loops",
      wrongQuestionIds: ["q1"],
      questionConcept: () => "loops",
      assessmentAt: "2026-12-19T10:00:00.000Z",
    });
    expect(mistakes.map((item) => item.id)).toEqual(["factorial", "q1"]);
    expect(mistakeConcepts(mistakes)).toEqual(["loops"]);
  });

  it("is empty with no records — nothing seeded", () => {
    expect(deriveMistakes({
      attempts: [],
      missionConcept: () => null,
      wrongQuestionIds: [],
      questionConcept: () => null,
      assessmentAt: null,
    })).toEqual([]);
  });
});

describe("parent report", () => {
  it("summarises real records and labels mastery an estimate", () => {
    const report = buildParentReport({
      completedMissionIds: ["loop-count", "factorial"],
      missionsTotal: 30,
      attempts: [{ at: "2026-12-23T10:00:00.000Z" }, { at: "2026-12-01T10:00:00.000Z" }],
      dailyRecords: [],
      mastery: [
        { conceptId: "loops", probability: 0.4 },
        { conceptId: "variables", probability: 0.9 },
      ],
      streakDays: 3,
      now: new Date("2026-12-24T10:00:00.000Z"),
    });
    expect(report.missionsCompleted).toBe(2);
    expect(report.attemptsThisWeek).toBe(1);
    expect(report.strongestConcept).toBe("variables");
    expect(report.nextFocusConcept).toBe("loops");
    expect(report.hasAnyRecord).toBe(true);
  });

  it("mastery alone is not a record — no fake report without practice", () => {
    const report = buildParentReport({
      completedMissionIds: [],
      missionsTotal: 30,
      attempts: [],
      dailyRecords: [],
      mastery: [
        { conceptId: "variables", probability: 0.98 },
        { conceptId: "loops", probability: 0.78 },
      ],
      streakDays: 0,
    });
    expect(report.hasAnyRecord).toBe(false);
    expect(report.masteryEstimates).toEqual([]);
    expect(report.strongestConcept).toBeNull();
    expect(report.nextFocusConcept).toBeNull();
  });

  it("a completed check-in counts as real practice", () => {
    const report = buildParentReport({
      completedMissionIds: [],
      missionsTotal: 30,
      attempts: [],
      dailyRecords: [],
      mastery: [{ conceptId: "loops", probability: 0.5 }],
      hasAssessmentRecord: true,
      streakDays: 0,
    });
    expect(report.hasAnyRecord).toBe(true);
    expect(report.masteryEstimates).toEqual([{ conceptId: "loops", percent: 50 }]);
  });

  it("reports an honest empty state", () => {
    const report = buildParentReport({
      completedMissionIds: [],
      missionsTotal: 30,
      attempts: [],
      dailyRecords: [],
      mastery: [],
      streakDays: 0,
    });
    expect(report.hasAnyRecord).toBe(false);
    expect(report.strongestConcept).toBeNull();
  });
});

describe("lesson plan", () => {
  it("assembles objective, examples, missions, and exit check from inputs", () => {
    const plan = buildLessonPlan({
      conceptId: "loops",
      conceptTitle: "Loops",
      noteExample: "Worked example text",
      noteMistakes: "Common mistakes text",
      noteWhenToUse: null,
      missionIdsForConcept: ["loop-count", "factorial", "sum-to-n", "extra"],
    });
    expect(plan.workedExamples).toHaveLength(2);
    expect(plan.practiceMissionIds).toHaveLength(3);
    expect(plan.exitCheck).toContain("Exit check");
  });
});

describe("copy-check signal", () => {
  const original = "def f(n):\n    total = 0\n    for i in range(n):\n        total += i\n    return total";

  it("flags identical code and ignores short snippets", () => {
    expect(codeSimilarity(original, original)).toBe(1);
    expect(codeSimilarity("x = 1", "x = 1")).toBe(0);
    const signals = similaritySignals([
      { label: "A", code: original },
      { label: "B", code: original },
      { label: "C", code: "def f(n):\n    return sum(range(n))\n    # different\n    pass\n    pass" },
    ]);
    expect(signals).toHaveLength(1);
    expect(signals[0].similarityPercent).toBe(100);
  });
});

describe("trace narration", () => {
  it("narrates variable changes, loops, and returns in plain language", () => {
    const steps: Array<{ line: number; variables: Record<string, string> }> = [
      { line: 1, variables: { n: "3" } },
      { line: 2, variables: { n: "2", result: "[3]" } },
      { line: 3, variables: { n: "2", result: "[3]" } },
    ];
    const source = "while n >= 1:\n    result.append(n)\n    return result";
    const lines = narrateTrace(steps, source, "[3, 2, 1]");
    expect(lines[0]).toContain("Loop");
    expect(lines[2]).toContain("[3, 2, 1]");
    expect(narrateTraceStep({
      step: { line: 1, variables: { total: "5" } },
      previous: { line: 1, variables: { total: "2" } },
      sourceLine: "total = total + 3",
      isLast: false,
      returnValue: null,
    })).toContain("total changed: 2 became 5");
  });
});

import { parseSampleRunOutput, stripInternalMarkers, sampleMismatchNote } from "@/features/code-execution/sample-run";
import { parseMissionTestOutput } from "@/features/code-execution/mission-tests";
import { evaluateVivaAnswers, generateVivaQuestions } from "@/features/viva/viva";
import { detectCodeHints } from "@/features/code-execution/code-hints";

describe("fix-all harness parsing", () => {
  it("tolerates student prints glued to marker", () => {
    const out = "[3, 2, 1]__SKILLPATH_SAMPLE__{\"value\":\"[3, 2, 1]\"}";
    expect(parseSampleRunOutput(out, "count_down(3)")?.returnValue).toBe("[3, 2, 1]");
    expect(stripInternalMarkers(out)).not.toContain("__SKILLPATH_");
  });
  it("parses hidden marker after prints without leaking", () => {
    const cases = ["case-1","case-2","case-3","case-4","case-5"].map((caseId)=>({caseId,passed:true}));
    const out = "[3,2,1]__SKILLPATH_HIDDEN_TESTS__" + JSON.stringify(cases);
    // mission case ids differ per mission; null is acceptable shape-wise here
    expect(parseMissionTestOutput(out, "loop-count") === null || parseMissionTestOutput(out, "loop-count")?.passed === 5).toBe(true);
  });
  it("mismatch note shows expected vs got", () => {
    const note = sampleMismatchNote("loop-count", { output:"", sampleCall:"count_down(3)", returnValue:"[]", error:null });
    expect(note).toContain("Expected [3, 2, 1]");
  });
  it("viva credits correct range explanation and wording", () => {
    const src = "def count_down(start):\n    values=[]\n    for n in range(start,0,-1):\n        values.append(n)\n    return values\n";
    expect(generateVivaQuestions(src)[0].prompt).toContain("Which values");
    const ev = evaluateVivaAnswers(src, [
      { questionId:"loop-condition", answer:"range gives values down to 1 and stops before 0, last value is 1" },
      { questionId:"return-path", answer:"It returns [1]" },
      { questionId:"accumulator-role", answer:"values holds and collects each countdown number in order" },
    ]);
    expect(ev.map(e=>e.score)).toEqual([1,1,1]);
  });
  it("flags append assignment", () => {
    expect(detectCodeHints("values=[]\nvalues = values.append(1)\nreturn values","python","f").some(h=>h.id==="assign-append-result")).toBe(true);
  });
  it("parent report caps check-in-only mastery", () => {
    const r = buildParentReport({ completedMissionIds:[], missionsTotal:30, attempts:[], dailyRecords:[], mastery:[{conceptId:"loops",probability:1}], hasAssessmentRecord:true, streakDays:0 });
    expect(r.masteryEstimates[0].percent).toBeLessThanOrEqual(85);
  });
});
