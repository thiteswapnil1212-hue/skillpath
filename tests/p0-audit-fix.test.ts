import { afterEach, describe, expect, it } from "vitest";
import { signIdentityCookie, verifyIdentityCookie } from "@/lib/auth/signed-cookie";
import { isStudentDemoModeEnabled } from "@/lib/auth/student-session";
import { isDemoTeacherId, isTeacherDemoModeEnabled } from "@/lib/auth/teacher-session";
import { checkRateLimit, resetRateLimitsForTests } from "@/lib/rate-limit";
import {
  buildMissionHarness,
  getMissionHiddenTests,
  parseMissionTestOutput,
} from "@/features/code-execution/mission-tests";
import { buildCountDownHarness, parseCountDownTestOutput } from "@/features/code-execution/count-down-tests";
import { getPublicQuestions, scoreAssessment } from "@/features/assessments/question-bank";

const ENV_KEYS = ["STUDENT_DEMO_MODE", "TEACHER_DEMO_MODE", "SKILLPATH_COOKIE_SECRET"] as const;
const savedEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]));

afterEach(() => {
  resetRateLimitsForTests();
  for (const key of ENV_KEYS) {
    const value = savedEnv.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("P0-1 signed identity cookies", () => {
  it("verifies only server-issued, purpose-bound values", () => {
    process.env.SKILLPATH_COOKIE_SECRET = "test-secret-with-at-least-32-characters";
    const id = "123e4567-e89b-42d3-a456-426614174000";
    const cookie = signIdentityCookie("anon-learner", id);
    expect(verifyIdentityCookie("anon-learner", cookie)).toBe(id);
    // Plain claimed ids (the old account-id cookie) never verify.
    expect(verifyIdentityCookie("anon-learner", id)).toBeNull();
    expect(verifyIdentityCookie("anon-learner", "victim-account-id")).toBeNull();
    // Cross-purpose replay fails.
    expect(verifyIdentityCookie("demo-student", cookie)).toBeNull();
    expect(verifyIdentityCookie("demo-teacher", cookie)).toBeNull();
    // Tampering fails.
    expect(verifyIdentityCookie("anon-learner", `${cookie}x`)).toBeNull();
  });
});

describe("P0-5 demo mode is opt-in", () => {
  it("only exactly 'true' enables demo paths", () => {
    delete process.env.STUDENT_DEMO_MODE;
    delete process.env.TEACHER_DEMO_MODE;
    expect(isStudentDemoModeEnabled()).toBe(false);
    expect(isTeacherDemoModeEnabled()).toBe(false);
    process.env.STUDENT_DEMO_MODE = "yes";
    process.env.TEACHER_DEMO_MODE = "1";
    expect(isStudentDemoModeEnabled()).toBe(false);
    expect(isTeacherDemoModeEnabled()).toBe(false);
    process.env.STUDENT_DEMO_MODE = "true";
    process.env.TEACHER_DEMO_MODE = "true";
    expect(isStudentDemoModeEnabled()).toBe(true);
    expect(isTeacherDemoModeEnabled()).toBe(true);
  });

  it("demo teacher ids are per-browser, never the shared constant", () => {
    expect(isDemoTeacherId("demo-teacher")).toBe(false);
    expect(isDemoTeacherId("demo-teacher:123e4567-e89b-42d3-a456-426614174000")).toBe(true);
  });
});

describe("P0-2/P0-3 browser practice submit nonce", () => {
  it("harness carries the per-submit nonce and forged marker fails", () => {
    const tests = getMissionHiddenTests("array-sum");
    expect(tests).not.toBeNull();
    const harness = buildMissionHarness("array-sum", "javascript", "abc123nonce");
    expect(harness).toContain("__SKILLPATH_HIDDEN_TESTS__abc123nonce");
    const forged = `__SKILLPATH_HIDDEN_TESTS__${JSON.stringify(
      tests!.cases.map((testCase) => ({ caseId: testCase.caseId, passed: true })),
    )}`;
    expect(parseMissionTestOutput(forged, "array-sum", "abc123nonce")).toBeNull();
    const genuine = `__SKILLPATH_HIDDEN_TESTS__abc123nonce${JSON.stringify(
      tests!.cases.map((testCase) => ({ caseId: testCase.caseId, passed: true })),
    )}`;
    expect(parseMissionTestOutput(genuine, "array-sum", "abc123nonce")?.passed)
      .toBe(tests!.cases.length);
  });

  it("countDown harness requires the nonce", () => {
    expect(buildCountDownHarness("python", "nonce42"))
      .toContain("__SKILLPATH_HIDDEN_TESTS__nonce42");
    const results = [
      { caseId: "start-3", passed: true },
      { caseId: "start-1", passed: true },
      { caseId: "start-5", passed: true },
      { caseId: "start-0", passed: true },
      { caseId: "start-10", passed: true },
    ];
    expect(parseCountDownTestOutput(
      `__SKILLPATH_HIDDEN_TESTS__nonce42${JSON.stringify(results)}`, "nonce42",
    )?.verdict).toBe("passed");
    expect(parseCountDownTestOutput(
      `__SKILLPATH_HIDDEN_TESTS__${JSON.stringify(results)}`, "nonce42",
    )).toBeNull();
  });
});

describe("P0-4 check-in keys stay server-side", () => {
  it("public questions carry no key or explanation", () => {
    const questions = getPublicQuestions(() => 0.5);
    expect(questions.length).toBeGreaterThan(0);
    for (const question of questions) {
      expect(question).not.toHaveProperty("correctChoiceId");
      expect(question).not.toHaveProperty("explanation");
    }
  });

  it("correct answers are balanced across choice ids", () => {
    // Score every bank question with each choice id via the public draw:
    // always answering one letter must stay near chance (25%).
    const questions = getPublicQuestions(() => 0.25);
    for (const letter of ["a", "b", "c", "d"]) {
      const result = scoreAssessment(
        questions.map((question) => ({ questionId: question.id, choiceId: letter })),
      );
      expect(result.score / result.total).toBeLessThan(0.6);
    }
  });
});

describe("P0-8 rate limiter eviction", () => {
  it("does not clear every counter when the key cap is reached", () => {
    const start = 5_000_000;
    expect(checkRateLimit("victim", 1, 60_000, start).allowed).toBe(true);
    for (let index = 0; index < 10_050; index += 1) {
      checkRateLimit(`rotating-${index}`, 1, 60_000, start + index);
    }
    // The victim bucket may be evicted as soonest-expiring, but a bucket
    // created late in the burst must still be limited — counters were
    // not all cleared at once.
    expect(checkRateLimit("rotating-10049", 1, 60_000, start + 10_050).allowed).toBe(false);
  });
});
