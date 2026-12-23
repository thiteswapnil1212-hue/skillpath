import { describe, expect, it } from "vitest";
import {
  assignmentDueStatus,
  atRiskLearners,
  buildClassReportCsv,
  buildHeatmap,
  classCompletionEstimate,
  conceptStatsFromResponses,
  heatBand,
  sampleLearners,
  type LearnerInsight,
} from "@/features/teacher-analytics/insights";
import { withAnnouncement, withoutAnnouncement, type ClassAnnouncement } from "@/features/classes/announcements";
import { buildBankQuizAssignmentQuestions, getBankQuizQuestions } from "@/features/assessments/question-bank";

const NOW = new Date("2026-12-23T12:00:00.000Z");

function learner(overrides: Partial<LearnerInsight>): LearnerInsight {
  return {
    id: "learner-1",
    label: "learner@example.com",
    lastActiveAt: NOW.toISOString(),
    attemptCount: 2,
    averagePercent: 80,
    conceptStats: [],
    activeDates: ["2026-12-23"],
    hintLevelMax: null,
    vivaSummary: null,
    ...overrides,
  };
}

describe("weak-concept heatmap", () => {
  it("aggregates correct rates per concept with honest no-data cells", () => {
    const learners = [
      learner({ conceptStats: [{ conceptId: "loops", correct: 1, total: 5 }] }),
      learner({ id: "learner-2", conceptStats: [{ conceptId: "loops", correct: 2, total: 5 }] }),
    ];
    const [loops, arrays] = buildHeatmap(learners, ["loops", "arrays"]);
    expect(loops).toMatchObject({ percent: 30, band: "struggling", correct: 3, total: 10, learnersWithData: 2 });
    expect(arrays).toMatchObject({ percent: null, band: "no-data", total: 0 });
  });

  it("bands percentages without fake precision", () => {
    expect(heatBand(null)).toBe("no-data");
    expect(heatBand(49)).toBe("struggling");
    expect(heatBand(50)).toBe("developing");
    expect(heatBand(75)).toBe("strong");
  });

  it("builds concept stats from responses, skipping untagged ones", () => {
    const stats = conceptStatsFromResponses([
      { conceptId: "loops", correct: true },
      { conceptId: "loops", correct: false },
      { conceptId: null, correct: false },
    ]);
    expect(stats).toEqual([{ conceptId: "loops", correct: 1, total: 2 }]);
  });
});

describe("rule-based at-risk flags", () => {
  it("flags inactivity, low average, and repeated misses with plain reasons", () => {
    const flags = atRiskLearners([
      learner({ id: "inactive", lastActiveAt: "2026-12-10T12:00:00.000Z" }),
      learner({ id: "low", averagePercent: 40, attemptCount: 3 }),
      learner({ id: "misses", conceptStats: [{ conceptId: "loops", correct: 1, total: 5 }] }),
      learner({ id: "fine" }),
    ], NOW);
    expect(flags.map((flag) => flag.learnerId)).toEqual(["inactive", "low", "misses"]);
    expect(flags[0].reasons[0]).toContain("Inactive for 13 days");
  });

  it("does not flag a single low attempt", () => {
    expect(atRiskLearners([learner({ averagePercent: 20, attemptCount: 1 })], NOW)).toEqual([]);
  });
});

describe("class report CSV", () => {
  it("labels mastery as an estimate and marks sample data", () => {
    const csv = buildClassReportCsv(
      [learner({ label: "Asha, A.", conceptStats: [{ conceptId: "loops", correct: 3, total: 4 }] })],
      ["loops"],
      () => "Loops",
      true,
    );
    const [header, row] = csv.trim().split("\n");
    expect(header).toContain("Loops mastery estimate %");
    expect(row).toContain('"Asha, A."');
    expect(row).toContain("75");
    expect(row).toContain("Sample demo data");
  });
});

describe("assignment due status", () => {
  it("distinguishes overdue, due soon, open, and no due date", () => {
    expect(assignmentDueStatus(null, NOW).status).toBe("no-due-date");
    expect(assignmentDueStatus("2026-12-20T00:00:00.000Z", NOW).status).toBe("overdue");
    expect(assignmentDueStatus("2026-12-24T12:00:00.000Z", NOW).status).toBe("due-soon");
    expect(assignmentDueStatus("2027-01-10T12:00:00.000Z", NOW).status).toBe("open");
  });

  it("caps completion estimates and stays honest without members", () => {
    expect(classCompletionEstimate(3, null)).toBeNull();
    expect(classCompletionEstimate(3, 0)).toBeNull();
    expect(classCompletionEstimate(9, 4)).toBe(100);
    expect(classCompletionEstimate(1, 4)).toBe(25);
  });
});

describe("sample class", () => {
  it("is labelled as demo data in every learner label", () => {
    const sample = sampleLearners(NOW);
    expect(sample.length).toBeGreaterThan(0);
    expect(sample.every((item) => item.label.includes("demo data"))).toBe(true);
  });
});

describe("announcements store", () => {
  const item = (id: string): ClassAnnouncement => ({
    id, classId: null, className: null, title: `T${id}`, body: "Body", createdAt: NOW.toISOString(),
  });

  it("prepends, dedupes by id, and removes", () => {
    const list = withAnnouncement(withAnnouncement([], item("1")), item("2"));
    expect(list.map((entry) => entry.id)).toEqual(["2", "1"]);
    expect(withAnnouncement(list, item("1")).map((entry) => entry.id)).toEqual(["1", "2"]);
    expect(withoutAnnouncement(list, "2").map((entry) => entry.id)).toEqual(["1"]);
  });
});

describe("bank quiz builder", () => {
  it("previews only chosen concepts and difficulties, without answer keys", () => {
    const questions = getBankQuizQuestions(["loops"], ["starter"], 10, () => 0.5);
    expect(questions.length).toBeGreaterThan(0);
    expect(questions.every((question) => question.conceptId === "loops" && question.difficulty === "starter")).toBe(true);
    for (const question of questions) expect(question).not.toHaveProperty("correctChoiceId");
  });

  it("builds assignment questions server-side with the correct option text", () => {
    const preview = getBankQuizQuestions(["loops"], ["starter", "developing", "stretch"], 3, () => 0.5);
    const built = buildBankQuizAssignmentQuestions(preview.map((question) => question.id), "Programming", "Loops");
    expect(built).toHaveLength(preview.length);
    for (const question of built) {
      expect(question.options).toContain(question.correctAnswer);
      expect(question.generationStatus).toBe("grounded");
      expect(question.reviewStatus).toBe("reviewed");
    }
    expect(buildBankQuizAssignmentQuestions(["not-a-question"], "Programming", "Loops")).toEqual([]);
  });
});
