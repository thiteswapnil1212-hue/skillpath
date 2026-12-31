import { describe, expect, it } from "vitest";
import { csvCell as insightsCsvCell } from "@/features/teacher-analytics/insights";
import { csvCell as exportCsvCell } from "@/components/student/export-progress";
import { scoreQuestions } from "@/features/teacher-portal/scoring";
import { toIsoTimestamp } from "@/lib/neon/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { DEMO_SAMPLE_MASTERY, withoutDemoSample } from "@/features/assessments/local-mastery-store";
import { buildMissionHarness, parseMissionTestOutput } from "@/features/code-execution/mission-tests";
import { ARENA_MISSION_DETAILS } from "@/data/learning";
import type { GeneratedQuestion } from "@/features/teacher-portal/contracts";

describe("audit P1: CSV formula injection", () => {
  it("neutralises formula-leading string cells in both exporters", () => {
    for (const cell of [insightsCsvCell, exportCsvCell]) {
      expect(cell("=SUM(A1:A9)")).toBe("'=SUM(A1:A9)");
      expect(cell("+2+2")).toBe("'+2+2");
      expect(cell("-2+2")).toBe("'-2+2");
      expect(cell("@SUM(A1)")).toBe("'@SUM(A1)");
      expect(cell("\t=SUM(A1)")).toBe("'\t=SUM(A1)");
      expect(cell("plain")).toBe("plain");
      expect(cell(-5)).toBe("-5");
    }
  });
});

describe("audit P1: non-ASCII scoring", () => {
  const question = {
    id: "q1",
    correctAnswer: "पाणी",
    topic: "Science",
    difficulty: "easy",
    conceptId: null,
  } as unknown as GeneratedQuestion;

  it("does not auto-pass a different Devanagari answer", () => {
    const [scored] = scoreQuestions([question], { q1: "आग" });
    expect(scored.correct).toBe(false);
  });

  it("passes the exact Devanagari answer and never an empty one", () => {
    expect(scoreQuestions([question], { q1: "पाणी" })[0].correct).toBe(true);
    expect(scoreQuestions([question], { q1: "" })[0].correct).toBe(false);
    expect(scoreQuestions([question], {})[0].correct).toBe(false);
  });
});

describe("audit P1: timestamp normalisation", () => {
  it("converts Date objects (Neon rows) to ISO strings", () => {
    const date = new Date("2026-12-31T10:00:00.000Z");
    expect(toIsoTimestamp(date)).toBe("2026-12-31T10:00:00.000Z");
    expect(toIsoTimestamp("2026-12-31T10:00:00.000Z")).toBe("2026-12-31T10:00:00.000Z");
    expect(toIsoTimestamp(date.getTime())).toBe("2026-12-31T10:00:00.000Z");
    expect(toIsoTimestamp("not a date")).toBeUndefined();
    expect(toIsoTimestamp(null)).toBeUndefined();
    expect(toIsoTimestamp(undefined)).toBeUndefined();
  });
});

describe("audit P1: same-origin guard", () => {
  it("rejects cross-site browser posts and accepts same-origin ones", () => {
    const cross = new Request("https://skillpath.example/api/auth/signin", {
      method: "POST",
      headers: { host: "skillpath.example", origin: "https://evil.example", "sec-fetch-site": "cross-site" },
    });
    expect(isSameOriginRequest(cross)).toBe(false);
    const same = new Request("https://skillpath.example/api/auth/signin", {
      method: "POST",
      headers: { host: "skillpath.example", origin: "https://skillpath.example", "sec-fetch-site": "same-origin" },
    });
    expect(isSameOriginRequest(same)).toBe(true);
  });
});

describe("audit P1: demo sample mastery never becomes real", () => {
  it("strips sample items even alongside real progress", () => {
    const real = { conceptId: "loops", probability: 0.9, updatedAt: "2026-12-31T00:00:00.000Z" };
    expect(withoutDemoSample([...DEMO_SAMPLE_MASTERY, real])).toEqual([real]);
    expect(withoutDemoSample(DEMO_SAMPLE_MASTERY)).toEqual([]);
  });
});

describe("audit P1: mission harness actually executes", () => {
  it("runs the sort-array JS harness against a reference solution", () => {
    const solution = "function sortArray(values) { return [...values].sort((a, b) => a - b); }";
    const lines: string[] = [];
    const run = new Function("console", `${solution}\n${buildMissionHarness("sort-array", "javascript")}`);
    run({ log: (...values: unknown[]) => lines.push(values.join(" ")) });
    const result = parseMissionTestOutput(lines.join("\n"), "sort-array");
    expect(result).not.toBeNull();
    expect(result?.passed).toBe(result?.total);
    expect(result?.verdict).toBe("passed");
  });

  it("the Python sort-array starter is not already solved", () => {
    const starter = ARENA_MISSION_DETAILS["sort-array"].starterCode.python;
    expect(starter).not.toContain("sorted(values)");
    expect(starter).not.toContain(".sort()");
  });
});
