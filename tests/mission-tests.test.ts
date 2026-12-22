import { describe, expect, it, vi } from "vitest";
import { CodeExecutionProviderError, type CodeExecutionProvider } from "@/features/code-execution/contracts";
import {
  buildMissionHarness,
  getMissionHiddenTests,
  isArenaMissionId,
  MISSION_HIDDEN_TEST_RESULT_MARKER,
  parseMissionTestOutput,
  redactHiddenValues,
  runMissionHiddenTests,
} from "@/features/code-execution/mission-tests";
import type { CodeExecutionRequest, CodeExecutionResult } from "@/types/domain";

const marker = MISSION_HIDDEN_TEST_RESULT_MARKER;
const passingCases = [
  { caseId: "sum-123", passed: true },
  { caseId: "sum-neg", passed: true },
  { caseId: "sum-empty", passed: true },
  { caseId: "sum-single", passed: true },
  { caseId: "sum-repeat", passed: true },
];
const palindromePassingCases = [
  { caseId: "pal-racecar", passed: true },
  { caseId: "pal-panama", passed: true },
  { caseId: "pal-hello", passed: true },
  { caseId: "pal-empty", passed: true },
  { caseId: "pal-nixon", passed: true },
];

const fizzBuzzPassingCases = [
  { caseId: "fizz-5", passed: true },
  { caseId: "fizz-15", passed: true },
  { caseId: "fizz-1", passed: true },
  { caseId: "fizz-3", passed: true },
  { caseId: "fizz-0", passed: true },
];

const factorialPassingCases = [
  { caseId: "fact-0", passed: true },
  { caseId: "fact-1", passed: true },
  { caseId: "fact-5", passed: true },
  { caseId: "fact-10", passed: true },
  { caseId: "fact-negative", passed: true },
];

const countVowelsPassingCases = [
  { caseId: "vowels-hello", passed: true },
  { caseId: "vowels-upper", passed: true },
  { caseId: "vowels-empty", passed: true },
  { caseId: "vowels-rhythm", passed: true },
  { caseId: "vowels-education", passed: true },
];

const secondLargestPassingCases = [
  { caseId: "second-314", passed: true },
  { caseId: "second-dup-max", passed: true },
  { caseId: "second-single", passed: true },
  { caseId: "second-same", passed: true },
  { caseId: "second-negative", passed: true },
];

const sortArrayPassingCases = [
  { caseId: "sort-312", passed: true },
  { caseId: "sort-empty", passed: true },
  { caseId: "sort-single", passed: true },
  { caseId: "sort-negative", passed: true },
  { caseId: "sort-numeric", passed: true },
];

const storeScorePassingCases = [
  { caseId: "score-add", passed: true },
  { caseId: "score-zero-start", passed: true },
  { caseId: "score-lose", passed: true },
  { caseId: "score-no-change", passed: true },
  { caseId: "score-back-to-zero", passed: true },
];

const chooseRoutePassingCases = [
  { caseId: "route-walk-short", passed: true },
  { caseId: "route-walk-boundary", passed: true },
  { caseId: "route-cycle", passed: true },
  { caseId: "route-cycle-boundary", passed: true },
  { caseId: "route-bus", passed: true },
];

const arrayBasicsPassingCases = [
  { caseId: "basics-three", passed: true },
  { caseId: "basics-single", passed: true },
  { caseId: "basics-empty", passed: true },
  { caseId: "basics-two", passed: true },
  { caseId: "basics-negative", passed: true },
];

const functionHelperPassingCases = [
  { caseId: "greet-asha", passed: true },
  { caseId: "greet-ravi", passed: true },
  { caseId: "greet-empty", passed: true },
  { caseId: "greet-meera", passed: true },
  { caseId: "greet-kabir", passed: true },
];

const arrayWalkPassingCases = [
  { caseId: "above-mixed", passed: true },
  { caseId: "above-empty", passed: true },
  { caseId: "above-equal", passed: true },
  { caseId: "above-negative", passed: true },
  { caseId: "above-single", passed: true },
];


function providerWithOutput(output: string): CodeExecutionProvider {
  return {
    id: "mock-provider",
    execute: vi.fn().mockResolvedValue({ status: "completed", output, provider: "mock-provider" }),
  };
}

describe("array-sum hidden tests", () => {
  it.each([
    ["typescript", "function sumArray(values: number[]): number { return 0; }"],
    ["javascript", "function sumArray(values) { return 0; }"],
    ["python", "def sum_array(values):\n    return 0"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(passingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "array-sum", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: passingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("sum-123");
    expect(executedRequest.sourceCode).toContain(language === "python" ? "sum_array(" : "sumArray(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("array-sum", "typescript")).toContain("sumArray");
    expect(buildMissionHarness("array-sum", "typescript")).toContain(marker);
    expect(buildMissionHarness("array-sum", "javascript")).toContain("sumArray");
    expect(buildMissionHarness("array-sum", "python")).toContain("sum_array");
    expect(buildMissionHarness("array-sum", "python")).toContain(marker);
  });

  it("sort-array harness also verifies the input array is left unchanged, in every language", () => {
    for (const language of ["typescript", "javascript"] as const) {
      const harness = buildMissionHarness("sort-array", language);
      expect(harness).toContain("const __before = JSON.stringify(args);");
      expect(harness).toContain("JSON.stringify(args) === __before");
    }
    const pythonHarness = buildMissionHarness("sort-array", "python");
    expect(pythonHarness).toContain("__before = json.dumps(__case[\"args\"], sort_keys=True)");
    expect(pythonHarness).toContain('json.dumps(__case["args"], sort_keys=True) == __before');
    // Missions without the preserve-input promise keep the plain harness.
    expect(buildMissionHarness("array-sum", "javascript")).not.toContain("__before");
    expect(buildMissionHarness("array-sum", "python")).not.toContain("__before");
  });

  it("counts failures and rejects malformed output, wrong case ids, and unknown missions", () => {
    const failingOutput = `${marker}${JSON.stringify(passingCases.map((item, index) => ({ ...item, passed: index < 3 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "array-sum")).toMatchObject({ passed: 3, total: 5, verdict: "failed" });
    expect(parseMissionTestOutput(`${marker}not-json`, "array-sum")).toBeNull();
    expect(parseMissionTestOutput(`${marker}[]`, "array-sum")).toBeNull();
    const wrongIds = `${marker}${JSON.stringify(passingCases.map((item, index) => (index === 4 ? { ...item, caseId: "sum-wrong" } : item)))}\n`;
    expect(parseMissionTestOutput(wrongIds, "array-sum")).toBeNull();
    expect(parseMissionTestOutput(`${marker}${JSON.stringify(passingCases)}\n`, "loop-count")).toBeNull();
    expect(parseMissionTestOutput(`${marker}${JSON.stringify(passingCases)}\n`, "no-such-mission")).toBeNull();
  });

  it("rejects running hidden tests for a mission without test cases", async () => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(passingCases)}\n`);
    const request: CodeExecutionRequest = { language: "javascript", sourceCode: "function countDown(start) { return []; }" };
    await expect(runMissionHiddenTests(request, "loop-count", provider)).rejects.toThrow(TypeError);
  });

  it("reports a bounded timeout for hostile top-level code", async () => {
    const provider: CodeExecutionProvider = {
      id: "slow-provider",
      execute: vi.fn((_request: CodeExecutionRequest, options: { signal: AbortSignal }) => new Promise<CodeExecutionResult>((_resolve, reject) => {
        options.signal.addEventListener("abort", () => reject(new CodeExecutionProviderError("timeout")), { once: true });
      })),
    };
    const request: CodeExecutionRequest = { language: "javascript", sourceCode: "while (true) {}" };

    await expect(runMissionHiddenTests(request, "array-sum", provider, 5)).resolves.toEqual({ kind: "provider-timeout" });
    expect(vi.mocked(provider.execute).mock.calls[0][0].sourceCode).toContain("while (true) {}");
  });
});


describe("palindrome-check hidden tests", () => {
  it.each([
    ["typescript", "function isPalindrome(text: string): boolean { return false; }"],
    ["javascript", "function isPalindrome(text) { return false; }"],
    ["python", "def is_palindrome(text):\n    return False"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(palindromePassingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "palindrome-check", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: palindromePassingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("pal-racecar");
    expect(executedRequest.sourceCode).toContain(language === "python" ? "is_palindrome(" : "isPalindrome(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("palindrome-check", "typescript")).toContain("isPalindrome");
    expect(buildMissionHarness("palindrome-check", "typescript")).toContain(marker);
    expect(buildMissionHarness("palindrome-check", "javascript")).toContain("isPalindrome");
    expect(buildMissionHarness("palindrome-check", "python")).toContain("is_palindrome");
    expect(buildMissionHarness("palindrome-check", "python")).toContain(marker);
  });

  it("counts failures for palindrome cases", () => {
    const failingOutput = `${marker}${JSON.stringify(palindromePassingCases.map((item, index) => ({ ...item, passed: index < 2 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "palindrome-check")).toMatchObject({ passed: 2, total: 5, verdict: "failed" });
  });
});

describe("fizzbuzz hidden tests", () => {
  it.each([
    ["typescript", "function fizzBuzz(n: number): string[] { return []; }"],
    ["javascript", "function fizzBuzz(n) { return []; }"],
    ["python", "def fizz_buzz(n):\n    return []"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(fizzBuzzPassingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "fizzbuzz", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: fizzBuzzPassingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("fizz-15");
    expect(executedRequest.sourceCode).toContain(language === "python" ? "fizz_buzz(" : "fizzBuzz(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("fizzbuzz", "typescript")).toContain("fizzBuzz");
    expect(buildMissionHarness("fizzbuzz", "typescript")).toContain(marker);
    expect(buildMissionHarness("fizzbuzz", "javascript")).toContain("fizzBuzz");
    expect(buildMissionHarness("fizzbuzz", "python")).toContain("fizz_buzz");
    expect(buildMissionHarness("fizzbuzz", "python")).toContain(marker);
  });

  it("counts failures for fizzbuzz cases", () => {
    const failingOutput = `${marker}${JSON.stringify(fizzBuzzPassingCases.map((item, index) => ({ ...item, passed: index < 4 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "fizzbuzz")).toMatchObject({ passed: 4, total: 5, verdict: "failed" });
  });
});

describe("factorial hidden tests", () => {
  it.each([
    ["typescript", "function factorial(n: number): number { return 1; }"],
    ["javascript", "function factorial(n) { return 1; }"],
    ["python", "def factorial(n):\n    return 1"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(factorialPassingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "factorial", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: factorialPassingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("fact-negative");
    expect(executedRequest.sourceCode).toContain("factorial(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("factorial", "typescript")).toContain("factorial");
    expect(buildMissionHarness("factorial", "typescript")).toContain(marker);
    expect(buildMissionHarness("factorial", "javascript")).toContain("factorial");
    expect(buildMissionHarness("factorial", "python")).toContain("factorial");
    expect(buildMissionHarness("factorial", "python")).toContain(marker);
  });

  it("counts failures for factorial cases", () => {
    const failingOutput = `${marker}${JSON.stringify(factorialPassingCases.map((item, index) => ({ ...item, passed: index < 1 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "factorial")).toMatchObject({ passed: 1, total: 5, verdict: "failed" });
  });
});

describe("count-vowels hidden tests", () => {
  it.each([
    ["typescript", "function countVowels(text: string): number { return 0; }"],
    ["javascript", "function countVowels(text) { return 0; }"],
    ["python", "def count_vowels(text):\n    return 0"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(countVowelsPassingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "count-vowels", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: countVowelsPassingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("vowels-rhythm");
    expect(executedRequest.sourceCode).toContain(language === "python" ? "count_vowels(" : "countVowels(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("count-vowels", "typescript")).toContain("countVowels");
    expect(buildMissionHarness("count-vowels", "typescript")).toContain(marker);
    expect(buildMissionHarness("count-vowels", "javascript")).toContain("countVowels");
    expect(buildMissionHarness("count-vowels", "python")).toContain("count_vowels");
    expect(buildMissionHarness("count-vowels", "python")).toContain(marker);
  });

  it("counts failures for count-vowels cases", () => {
    const failingOutput = `${marker}${JSON.stringify(countVowelsPassingCases.map((item, index) => ({ ...item, passed: index < 3 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "count-vowels")).toMatchObject({ passed: 3, total: 5, verdict: "failed" });
  });
});

describe("second-largest hidden tests", () => {
  it.each([
    ["typescript", "function secondLargest(values: number[]): number | null { return null; }"],
    ["javascript", "function secondLargest(values) { return null; }"],
    ["python", "def second_largest(values):\n    return None"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(secondLargestPassingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "second-largest", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: secondLargestPassingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("second-dup-max");
    expect(executedRequest.sourceCode).toContain(language === "python" ? "second_largest(" : "secondLargest(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("second-largest", "typescript")).toContain("secondLargest");
    expect(buildMissionHarness("second-largest", "typescript")).toContain(marker);
    expect(buildMissionHarness("second-largest", "javascript")).toContain("secondLargest");
    expect(buildMissionHarness("second-largest", "python")).toContain("second_largest");
    expect(buildMissionHarness("second-largest", "python")).toContain(marker);
  });

  it("counts failures for second-largest cases", () => {
    const failingOutput = `${marker}${JSON.stringify(secondLargestPassingCases.map((item, index) => ({ ...item, passed: index < 2 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "second-largest")).toMatchObject({ passed: 2, total: 5, verdict: "failed" });
  });
});

describe("sort-array hidden tests", () => {
  it.each([
    ["typescript", "function sortArray(values: number[]): number[] { return []; }"],
    ["javascript", "function sortArray(values) { return []; }"],
    ["python", "def sort_array(values):\n    return []"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(sortArrayPassingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "sort-array", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: sortArrayPassingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("sort-numeric");
    expect(executedRequest.sourceCode).toContain(language === "python" ? "sort_array(" : "sortArray(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("sort-array", "typescript")).toContain("sortArray");
    expect(buildMissionHarness("sort-array", "typescript")).toContain(marker);
    expect(buildMissionHarness("sort-array", "javascript")).toContain("sortArray");
    expect(buildMissionHarness("sort-array", "python")).toContain("sort_array");
    expect(buildMissionHarness("sort-array", "python")).toContain(marker);
  });

  it("counts failures for sort-array cases", () => {
    const failingOutput = `${marker}${JSON.stringify(sortArrayPassingCases.map((item, index) => ({ ...item, passed: index < 4 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "sort-array")).toMatchObject({ passed: 4, total: 5, verdict: "failed" });
  });
});

describe("store-a-score hidden tests", () => {
  it.each([
    ["typescript", "function updateScore(score: number, points: number): number { return score; }"],
    ["javascript", "function updateScore(score, points) { return score; }"],
    ["python", "def update_score(score, points):\n    return score"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(storeScorePassingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "store-a-score", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: storeScorePassingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("score-back-to-zero");
    expect(executedRequest.sourceCode).toContain(language === "python" ? "update_score(" : "updateScore(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("store-a-score", "typescript")).toContain("updateScore");
    expect(buildMissionHarness("store-a-score", "typescript")).toContain(marker);
    expect(buildMissionHarness("store-a-score", "javascript")).toContain("updateScore");
    expect(buildMissionHarness("store-a-score", "python")).toContain("update_score");
    expect(buildMissionHarness("store-a-score", "python")).toContain(marker);
  });

  it("counts failures for store-a-score cases", () => {
    const failingOutput = `${marker}${JSON.stringify(storeScorePassingCases.map((item, index) => ({ ...item, passed: index < 4 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "store-a-score")).toMatchObject({ passed: 4, total: 5, verdict: "failed" });
  });
});

describe("choose-a-route hidden tests", () => {
  it.each([
    ["typescript", "function routeFor(distance: number): string { return 'walk'; }"],
    ["javascript", "function routeFor(distance) { return 'walk'; }"],
    ["python", "def route_for(distance):\n    return 'walk'"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(chooseRoutePassingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "choose-a-route", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: chooseRoutePassingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("route-cycle-boundary");
    expect(executedRequest.sourceCode).toContain(language === "python" ? "route_for(" : "routeFor(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("choose-a-route", "typescript")).toContain("routeFor");
    expect(buildMissionHarness("choose-a-route", "typescript")).toContain(marker);
    expect(buildMissionHarness("choose-a-route", "javascript")).toContain("routeFor");
    expect(buildMissionHarness("choose-a-route", "python")).toContain("route_for");
    expect(buildMissionHarness("choose-a-route", "python")).toContain(marker);
  });

  it("counts failures for choose-a-route cases", () => {
    const failingOutput = `${marker}${JSON.stringify(chooseRoutePassingCases.map((item, index) => ({ ...item, passed: index < 4 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "choose-a-route")).toMatchObject({ passed: 4, total: 5, verdict: "failed" });
  });
});

describe("array-basics hidden tests", () => {
  it.each([
    ["typescript", "function firstAndLast(values: number[]): number[] { return []; }"],
    ["javascript", "function firstAndLast(values) { return []; }"],
    ["python", "def first_and_last(values):\n    return []"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(arrayBasicsPassingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "array-basics", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: arrayBasicsPassingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("basics-negative");
    expect(executedRequest.sourceCode).toContain(language === "python" ? "first_and_last(" : "firstAndLast(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("array-basics", "typescript")).toContain("firstAndLast");
    expect(buildMissionHarness("array-basics", "typescript")).toContain(marker);
    expect(buildMissionHarness("array-basics", "javascript")).toContain("firstAndLast");
    expect(buildMissionHarness("array-basics", "python")).toContain("first_and_last");
    expect(buildMissionHarness("array-basics", "python")).toContain(marker);
  });

  it("counts failures for array-basics cases", () => {
    const failingOutput = `${marker}${JSON.stringify(arrayBasicsPassingCases.map((item, index) => ({ ...item, passed: index < 4 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "array-basics")).toMatchObject({ passed: 4, total: 5, verdict: "failed" });
  });
});

describe("function-helper hidden tests", () => {
  it.each([
    ["typescript", "function greet(name: string): string { return ''; }"],
    ["javascript", "function greet(name) { return ''; }"],
    ["python", "def greet(name):\n    return ''"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(functionHelperPassingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "function-helper", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: functionHelperPassingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("greet-empty");
    expect(executedRequest.sourceCode).toContain(language === "python" ? "greet(" : "greet(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("function-helper", "typescript")).toContain("greet");
    expect(buildMissionHarness("function-helper", "typescript")).toContain(marker);
    expect(buildMissionHarness("function-helper", "javascript")).toContain("greet");
    expect(buildMissionHarness("function-helper", "python")).toContain("greet");
    expect(buildMissionHarness("function-helper", "python")).toContain(marker);
  });

  it("counts failures for function-helper cases", () => {
    const failingOutput = `${marker}${JSON.stringify(functionHelperPassingCases.map((item, index) => ({ ...item, passed: index < 4 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "function-helper")).toMatchObject({ passed: 4, total: 5, verdict: "failed" });
  });
});

describe("array-walk hidden tests", () => {
  it.each([
    ["typescript", "function countAbove(values: number[], limit: number): number { return 0; }"],
    ["javascript", "function countAbove(values, limit) { return 0; }"],
    ["python", "def count_above(values, limit):\n    return 0"],
  ] as const)("builds a hidden-test execution harness for %s", async (language, sourceCode) => {
    const provider = providerWithOutput(`${marker}${JSON.stringify(arrayWalkPassingCases)}\n`);
    const request: CodeExecutionRequest = { language, sourceCode };
    const result = await runMissionHiddenTests(request, "array-walk", provider);

    expect(result).toEqual({
      kind: "hidden-tests",
      result: { cases: arrayWalkPassingCases, passed: 5, total: 5, verdict: "passed" },
    });
    const executedRequest = vi.mocked(provider.execute).mock.calls[0][0];
    expect(executedRequest.sourceCode).toContain(sourceCode);
    expect(executedRequest.sourceCode).toContain("above-negative");
    expect(executedRequest.sourceCode).toContain(language === "python" ? "count_above(" : "countAbove(");
  });

  it("embeds the function name and result marker in the harness for each language", () => {
    expect(buildMissionHarness("array-walk", "typescript")).toContain("countAbove");
    expect(buildMissionHarness("array-walk", "typescript")).toContain(marker);
    expect(buildMissionHarness("array-walk", "javascript")).toContain("countAbove");
    expect(buildMissionHarness("array-walk", "python")).toContain("count_above");
    expect(buildMissionHarness("array-walk", "python")).toContain(marker);
  });

  it("counts failures for array-walk cases", () => {
    const failingOutput = `${marker}${JSON.stringify(arrayWalkPassingCases.map((item, index) => ({ ...item, passed: index < 4 })))}\n`;
    expect(parseMissionTestOutput(failingOutput, "array-walk")).toMatchObject({ passed: 4, total: 5, verdict: "failed" });
  });
});

describe("mission test registry", () => {
  it("returns hidden tests for known missions and null for unknown ones", () => {
    expect(getMissionHiddenTests("array-sum")?.id).toBe("array-sum");
    expect(getMissionHiddenTests("reverse-string")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("max-element")?.functionName.python).toBe("max_element");
    expect(getMissionHiddenTests("palindrome-check")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("palindrome-check")?.functionName.python).toBe("is_palindrome");
    expect(getMissionHiddenTests("fizzbuzz")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("fizzbuzz")?.functionName.python).toBe("fizz_buzz");
    expect(getMissionHiddenTests("factorial")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("factorial")?.cases[4]).toEqual({ caseId: "fact-negative", args: [-3], expected: -1 });
    expect(getMissionHiddenTests("count-vowels")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("count-vowels")?.functionName.python).toBe("count_vowels");
    expect(getMissionHiddenTests("count-vowels")?.cases[3]).toEqual({ caseId: "vowels-rhythm", args: ["rhythm"], expected: 0 });
    expect(getMissionHiddenTests("second-largest")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("second-largest")?.functionName.python).toBe("second_largest");
    expect(getMissionHiddenTests("second-largest")?.cases[1]).toEqual({ caseId: "second-dup-max", args: [[5, 5, 4]], expected: 4 });
    expect(getMissionHiddenTests("second-largest")?.cases[2]).toEqual({ caseId: "second-single", args: [[7]], expected: null });
    expect(getMissionHiddenTests("sort-array")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("sort-array")?.functionName.python).toBe("sort_array");
    expect(getMissionHiddenTests("sort-array")?.cases[4]).toEqual({ caseId: "sort-numeric", args: [[2, 10, 1]], expected: [1, 2, 10] });
    expect(getMissionHiddenTests("store-a-score")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("store-a-score")?.functionName.python).toBe("update_score");
    expect(getMissionHiddenTests("store-a-score")?.cases[2]).toEqual({ caseId: "score-lose", args: [20, -5], expected: 15 });
    expect(getMissionHiddenTests("choose-a-route")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("choose-a-route")?.functionName.python).toBe("route_for");
    expect(getMissionHiddenTests("choose-a-route")?.cases[3]).toEqual({ caseId: "route-cycle-boundary", args: [5], expected: "cycle" });
    expect(getMissionHiddenTests("array-basics")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("array-basics")?.functionName.python).toBe("first_and_last");
    expect(getMissionHiddenTests("array-basics")?.cases[1]).toEqual({ caseId: "basics-single", args: [[7]], expected: [7, 7] });
    expect(getMissionHiddenTests("function-helper")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("function-helper")?.functionName.python).toBe("greet");
    expect(getMissionHiddenTests("function-helper")?.cases[2]).toEqual({ caseId: "greet-empty", args: [""], expected: "Hello, friend!" });
    expect(getMissionHiddenTests("array-walk")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("array-walk")?.functionName.python).toBe("count_above");
    expect(getMissionHiddenTests("array-walk")?.cases[2]).toEqual({ caseId: "above-equal", args: [[2, 2, 2], 2], expected: 0 });
    expect(getMissionHiddenTests("loop-count")).toBeNull();
    expect(getMissionHiddenTests("no-such-mission")).toBeNull();
  });

  it("recognises only the fifteen arena mission ids", () => {
    expect(isArenaMissionId("loop-count")).toBe(true);
    expect(isArenaMissionId("array-sum")).toBe(true);
    expect(isArenaMissionId("reverse-string")).toBe(true);
    expect(isArenaMissionId("max-element")).toBe(true);
    expect(isArenaMissionId("palindrome-check")).toBe(true);
    expect(isArenaMissionId("fizzbuzz")).toBe(true);
    expect(isArenaMissionId("factorial")).toBe(true);
    expect(isArenaMissionId("count-vowels")).toBe(true);
    expect(isArenaMissionId("second-largest")).toBe(true);
    expect(isArenaMissionId("sort-array")).toBe(true);
    expect(isArenaMissionId("store-a-score")).toBe(true);
    expect(isArenaMissionId("choose-a-route")).toBe(true);
    expect(isArenaMissionId("array-basics")).toBe(true);
    expect(isArenaMissionId("function-helper")).toBe(true);
    expect(isArenaMissionId("array-walk")).toBe(true);
    expect(isArenaMissionId("no-such-mission")).toBe(false);
    expect(isArenaMissionId(42)).toBe(false);
    expect(isArenaMissionId(undefined)).toBe(false);
  });
});

describe("hidden-test error surfacing", () => {
  it("harness captures the raw error per case in every language", () => {
    expect(buildMissionHarness("array-sum", "python")).toContain('"error"');
    expect(buildMissionHarness("array-sum", "javascript")).toContain("error:");
    expect(buildMissionHarness("array-sum", "typescript")).toContain("error:");
  });

  it("parser keeps the error, redacts hidden values, and leaves wrong answers error-free", () => {
    const cases = [
      { caseId: "greet-asha", passed: false, error: "NameError: name 'totl' is not defined" },
      { caseId: "greet-ravi", passed: false },
      { caseId: "greet-empty", passed: false, error: 'ValueError: bad input "Ravi" expected "Hello, Ravi!"' },
      { caseId: "greet-meera", passed: true },
      { caseId: "greet-kabir", passed: true },
    ];
    const result = parseMissionTestOutput(`${marker}${JSON.stringify(cases)}`, "function-helper");
    expect(result?.cases[0].error).toContain("NameError");
    expect(result?.cases[1].error).toBeUndefined();
    // The empty-name case must not leak another case's values verbatim
    // when they match its own hidden args/expected forms.
    const greetEmpty = getMissionHiddenTests("function-helper")!.cases[2];
    expect(redactHiddenValues('ValueError: got "" want "Hello, friend!"', greetEmpty)).not.toContain("Hello, friend!");
  });
});
