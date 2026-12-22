import type { CodeExecutionRequest, CodeExecutionResult } from "@/types/domain";
import { executeCode, DEFAULT_PROVIDER_TIMEOUT_MS } from "./orchestrator";
import type { CodeExecutionProvider, ExecutionOutcome } from "./contracts";

// Same result marker as the countDown harness, so the client and the server
// parse hidden-test output the same way for every arena mission.
export const MISSION_HIDDEN_TEST_RESULT_MARKER = "__SKILLPATH_HIDDEN_TESTS__";

export interface MissionHiddenTestCase {
  caseId: string;
  args: unknown[];
  expected: unknown;
}

export interface MissionHiddenTests {
  id: string;
  functionName: { typescript: string; javascript: string; python: string };
  cases: MissionHiddenTestCase[];
  /** When true, a case only passes if the arguments are byte-identical
   * (by JSON) after the call — the mission spec promises the input is
   * left unchanged (sort-array). */
  preserveInput?: boolean;
}

export interface HiddenTestCaseResult {
  caseId: string;
  passed: boolean;
}

export interface MissionTestResult {
  cases: HiddenTestCaseResult[];
  passed: number;
  total: number;
  verdict: "passed" | "failed";
}

export type MissionExecutionOutcome =
  | { kind: "hidden-tests"; result: MissionTestResult }
  | Exclude<ExecutionOutcome, { kind: "result" }>;

/**
 * Hidden tests for the generic arena missions. Each mission has exactly 5
 * cases, matching the countDown harness, so the submission response contract
 * (5 cases, total 5) holds for every mission. Expected values are compared
 * by JSON, so no per-mission comparison code is needed.
 */
export const MISSION_HIDDEN_TESTS: Record<string, MissionHiddenTests> = {
  "array-sum": {
    id: "array-sum",
    functionName: { typescript: "sumArray", javascript: "sumArray", python: "sum_array" },
    cases: [
      { caseId: "sum-123", args: [[1, 2, 3]], expected: 6 },
      { caseId: "sum-neg", args: [[-1, 5]], expected: 4 },
      { caseId: "sum-empty", args: [[]], expected: 0 },
      { caseId: "sum-single", args: [[10]], expected: 10 },
      { caseId: "sum-repeat", args: [[2, 2, 2, 2]], expected: 8 },
    ],
  },
  "reverse-string": {
    id: "reverse-string",
    functionName: { typescript: "reverseString", javascript: "reverseString", python: "reverse_string" },
    cases: [
      { caseId: "reverse-hello", args: ["hello"], expected: "olleh" },
      { caseId: "reverse-empty", args: [""], expected: "" },
      { caseId: "reverse-single", args: ["a"], expected: "a" },
      { caseId: "reverse-palindrome", args: ["racecar"], expected: "racecar" },
      { caseId: "reverse-two", args: ["ab"], expected: "ba" },
    ],
  },
  "max-element": {
    id: "max-element",
    functionName: { typescript: "maxElement", javascript: "maxElement", python: "max_element" },
    cases: [
      { caseId: "max-mixed", args: [[3, 1, 4]], expected: 4 },
      { caseId: "max-negative", args: [[-5, -2, -9]], expected: -2 },
      { caseId: "max-single", args: [[7]], expected: 7 },
      { caseId: "max-ascending", args: [[1, 2, 3, 4, 5]], expected: 5 },
      { caseId: "max-zeros", args: [[0, 0]], expected: 0 },
    ],
  },
  "palindrome-check": {
    id: "palindrome-check",
    functionName: { typescript: "isPalindrome", javascript: "isPalindrome", python: "is_palindrome" },
    cases: [
      { caseId: "pal-racecar", args: ["Racecar"], expected: true },
      { caseId: "pal-panama", args: ["A man, a plan, a canal: Panama"], expected: true },
      { caseId: "pal-hello", args: ["hello"], expected: false },
      { caseId: "pal-empty", args: [""], expected: true },
      { caseId: "pal-nixon", args: ["No 'x' in Nixon"], expected: true },
    ],
  },
  "fizzbuzz": {
    id: "fizzbuzz",
    functionName: { typescript: "fizzBuzz", javascript: "fizzBuzz", python: "fizz_buzz" },
    cases: [
      { caseId: "fizz-5", args: [5], expected: ["1", "2", "Fizz", "4", "Buzz"] },
      { caseId: "fizz-15", args: [15], expected: ["1", "2", "Fizz", "4", "Buzz", "Fizz", "7", "8", "Fizz", "Buzz", "11", "Fizz", "13", "14", "FizzBuzz"] },
      { caseId: "fizz-1", args: [1], expected: ["1"] },
      { caseId: "fizz-3", args: [3], expected: ["1", "2", "Fizz"] },
      { caseId: "fizz-0", args: [0], expected: [] },
    ],
  },
  "factorial": {
    id: "factorial",
    functionName: { typescript: "factorial", javascript: "factorial", python: "factorial" },
    cases: [
      { caseId: "fact-0", args: [0], expected: 1 },
      { caseId: "fact-1", args: [1], expected: 1 },
      { caseId: "fact-5", args: [5], expected: 120 },
      { caseId: "fact-10", args: [10], expected: 3628800 },
      { caseId: "fact-negative", args: [-3], expected: -1 },
    ],
  },
  "count-vowels": {
    id: "count-vowels",
    functionName: { typescript: "countVowels", javascript: "countVowels", python: "count_vowels" },
    cases: [
      { caseId: "vowels-hello", args: ["hello"], expected: 2 },
      { caseId: "vowels-upper", args: ["AEIOU"], expected: 5 },
      { caseId: "vowels-empty", args: [""], expected: 0 },
      { caseId: "vowels-rhythm", args: ["rhythm"], expected: 0 },
      { caseId: "vowels-education", args: ["Education"], expected: 5 },
    ],
  },
  "second-largest": {
    id: "second-largest",
    functionName: { typescript: "secondLargest", javascript: "secondLargest", python: "second_largest" },
    cases: [
      { caseId: "second-314", args: [[3, 1, 4]], expected: 3 },
      { caseId: "second-dup-max", args: [[5, 5, 4]], expected: 4 },
      { caseId: "second-single", args: [[7]], expected: null },
      { caseId: "second-same", args: [[2, 2]], expected: null },
      { caseId: "second-negative", args: [[-5, -2, -9]], expected: -5 },
    ],
  },
  "sort-array": {
    id: "sort-array",
    preserveInput: true,
    functionName: { typescript: "sortArray", javascript: "sortArray", python: "sort_array" },
    cases: [
      { caseId: "sort-312", args: [[3, 1, 2]], expected: [1, 2, 3] },
      { caseId: "sort-empty", args: [[]], expected: [] },
      { caseId: "sort-single", args: [[5]], expected: [5] },
      { caseId: "sort-negative", args: [[-3, 0, -1]], expected: [-3, -1, 0] },
      { caseId: "sort-numeric", args: [[2, 10, 1]], expected: [1, 2, 10] },
    ],
  },
  "store-a-score": {
    id: "store-a-score",
    functionName: { typescript: "updateScore", javascript: "updateScore", python: "update_score" },
    cases: [
      { caseId: "score-add", args: [10, 5], expected: 15 },
      { caseId: "score-zero-start", args: [0, 10], expected: 10 },
      { caseId: "score-lose", args: [20, -5], expected: 15 },
      { caseId: "score-no-change", args: [7, 0], expected: 7 },
      { caseId: "score-back-to-zero", args: [-3, 3], expected: 0 },
    ],
  },
  "choose-a-route": {
    id: "choose-a-route",
    functionName: { typescript: "routeFor", javascript: "routeFor", python: "route_for" },
    cases: [
      { caseId: "route-walk-short", args: [0.5], expected: "walk" },
      { caseId: "route-walk-boundary", args: [1], expected: "walk" },
      { caseId: "route-cycle", args: [3], expected: "cycle" },
      { caseId: "route-cycle-boundary", args: [5], expected: "cycle" },
      { caseId: "route-bus", args: [12], expected: "bus" },
    ],
  },
  "array-basics": {
    id: "array-basics",
    functionName: { typescript: "firstAndLast", javascript: "firstAndLast", python: "first_and_last" },
    cases: [
      { caseId: "basics-three", args: [[1, 2, 3]], expected: [1, 3] },
      { caseId: "basics-single", args: [[7]], expected: [7, 7] },
      { caseId: "basics-empty", args: [[]], expected: [] },
      { caseId: "basics-two", args: [[5, 9]], expected: [5, 9] },
      { caseId: "basics-negative", args: [[-1, 0, 1]], expected: [-1, 1] },
    ],
  },
  "function-helper": {
    id: "function-helper",
    functionName: { typescript: "greet", javascript: "greet", python: "greet" },
    cases: [
      { caseId: "greet-asha", args: ["Asha"], expected: "Hello, Asha!" },
      { caseId: "greet-ravi", args: ["Ravi"], expected: "Hello, Ravi!" },
      { caseId: "greet-empty", args: [""], expected: "Hello, friend!" },
      { caseId: "greet-meera", args: ["Meera"], expected: "Hello, Meera!" },
      { caseId: "greet-kabir", args: ["Kabir"], expected: "Hello, Kabir!" },
    ],
  },
  "array-walk": {
    id: "array-walk",
    functionName: { typescript: "countAbove", javascript: "countAbove", python: "count_above" },
    cases: [
      { caseId: "above-mixed", args: [[1, 5, 3, 8], 4], expected: 2 },
      { caseId: "above-empty", args: [[], 0], expected: 0 },
      { caseId: "above-equal", args: [[2, 2, 2], 2], expected: 0 },
      { caseId: "above-negative", args: [[-1, 0, 1], -1], expected: 2 },
      { caseId: "above-single", args: [[10], 9], expected: 1 },
    ],
  },
};

export const ARENA_MISSION_IDS = ["loop-count", "array-sum", "reverse-string", "max-element", "palindrome-check", "fizzbuzz", "factorial", "count-vowels", "second-largest", "sort-array", "store-a-score", "choose-a-route", "array-basics", "function-helper", "array-walk"] as const;
export type ArenaMissionId = (typeof ARENA_MISSION_IDS)[number];

export function isArenaMissionId(value: unknown): value is ArenaMissionId {
  return typeof value === "string" && (ARENA_MISSION_IDS as readonly string[]).includes(value);
}

export function getMissionHiddenTests(missionId: string): MissionHiddenTests | null {
  return MISSION_HIDDEN_TESTS[missionId] ?? null;
}

function pythonCasesLiteral(tests: MissionHiddenTests): string {
  // JSON never contains a single quote unless a case string does; escape
  // backslashes and single quotes so the JSON stays a valid Python string.
  return JSON.stringify(tests.cases).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export function buildMissionHarness(missionId: string, language: CodeExecutionRequest["language"]): string {
  const tests = getMissionHiddenTests(missionId);
  if (!tests) throw new TypeError(`No hidden tests are defined for mission "${missionId}".`);
  const fn = tests.functionName[language];

  if (language === "python") {
    return `
import json
__skillpath_cases = json.loads('${pythonCasesLiteral(tests)}')
__skillpath_results = []
for __case in __skillpath_cases:
    try:
        __before = json.dumps(__case["args"], sort_keys=True)
        __actual = ${fn}(*__case["args"])
        __passed = json.dumps(__actual, sort_keys=True) == json.dumps(__case["expected"], sort_keys=True)${tests.preserveInput ? ' and json.dumps(__case["args"], sort_keys=True) == __before' : ''}
        __skillpath_results.append({"caseId": __case["caseId"], "passed": __passed})
    except Exception:
        __skillpath_results.append({"caseId": __case["caseId"], "passed": False})
print("${MISSION_HIDDEN_TEST_RESULT_MARKER}" + json.dumps(__skillpath_results, separators=(",", ":")))
`;
  }

  const call =
    language === "typescript"
      ? `(${fn} as (...args: unknown[]) => unknown)(...args)`
      : `${fn}(...args)`;
  return `
const __skillpathCases = ${JSON.stringify(tests.cases)};
const __skillpathResults = __skillpathCases.map(({ caseId, args, expected }) => {
  try {
    const __before = JSON.stringify(args);
    const actual = ${call};
    return { caseId, passed: JSON.stringify(actual) === JSON.stringify(expected)${tests.preserveInput ? ' && JSON.stringify(args) === __before' : ''} };
  } catch {
    return { caseId, passed: false };
  }
});
console.log("${MISSION_HIDDEN_TEST_RESULT_MARKER}" + JSON.stringify(__skillpathResults));
`;
}

function outputOf(result: CodeExecutionResult): string | null {
  if (result.output !== undefined) return result.output;
  if (result.stdout !== undefined) return result.stdout;
  return null;
}

export function parseMissionTestOutput(output: string, missionId: string): MissionTestResult | null {
  const tests = getMissionHiddenTests(missionId);
  if (!tests) return null;
  const resultLine = output
    .split(/\r?\n/)
    .reverse()
    .find((line) => line.startsWith(MISSION_HIDDEN_TEST_RESULT_MARKER));
  if (!resultLine) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(resultLine.slice(MISSION_HIDDEN_TEST_RESULT_MARKER.length)) as unknown;
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== tests.cases.length) return null;

  const cases: HiddenTestCaseResult[] = [];
  for (let index = 0; index < tests.cases.length; index += 1) {
    const item: unknown = parsed[index];
    if (
      !item
      || typeof item !== "object"
      || (item as Record<string, unknown>).caseId !== tests.cases[index].caseId
      || typeof (item as Record<string, unknown>).passed !== "boolean"
    ) {
      return null;
    }
    cases.push({
      caseId: tests.cases[index].caseId,
      passed: (item as Record<string, boolean>).passed,
    });
  }

  const passed = cases.filter((testCase) => testCase.passed).length;
  return {
    cases,
    passed,
    total: tests.cases.length,
    verdict: passed === tests.cases.length ? "passed" : "failed",
  };
}

export async function runMissionHiddenTests(
  request: CodeExecutionRequest,
  missionId: string,
  provider?: CodeExecutionProvider | null,
  timeoutMs = DEFAULT_PROVIDER_TIMEOUT_MS,
): Promise<MissionExecutionOutcome> {
  const harnessedRequest: CodeExecutionRequest = {
    language: request.language,
    sourceCode: `${request.sourceCode}\n${buildMissionHarness(missionId, request.language)}`,
  };
  const outcome = await executeCode(harnessedRequest, provider, timeoutMs);
  if (outcome.kind !== "result") return outcome;
  if (outcome.result.status !== "completed") return { kind: "provider-error" };

  const output = outputOf(outcome.result);
  const result = output === null ? null : parseMissionTestOutput(output, missionId);
  return result ? { kind: "hidden-tests", result } : { kind: "provider-error" };
}
