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
  /** Raw error "Type: message" when the case raised, with hidden
   * argument/expected values redacted. Absent for wrong answers. */
  error?: string;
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
  "swap-pair": {
    id: "swap-pair",
    functionName: { typescript: "swapPair", javascript: "swapPair", python: "swap_pair" },
    cases: [
      { caseId: "swap-basic", args: [3, 7], expected: [7, 3] },
      { caseId: "swap-equal", args: [5, 5], expected: [5, 5] },
      { caseId: "swap-negative", args: [-1, 4], expected: [4, -1] },
      { caseId: "swap-zero", args: [0, 9], expected: [9, 0] },
      { caseId: "swap-large", args: [100, 2], expected: [2, 100] },
    ],
  },
  "celsius-to-fahrenheit": {
    id: "celsius-to-fahrenheit",
    functionName: { typescript: "celsiusToFahrenheit", javascript: "celsiusToFahrenheit", python: "celsius_to_fahrenheit" },
    cases: [
      { caseId: "temp-freezing", args: [0], expected: 32 },
      { caseId: "temp-boiling", args: [100], expected: 212 },
      { caseId: "temp-room", args: [25], expected: 77 },
      { caseId: "temp-cold", args: [-40], expected: -40 },
      { caseId: "temp-warm", args: [30], expected: 86 },
    ],
  },
  "rectangle-area": {
    id: "rectangle-area",
    functionName: { typescript: "rectangleArea", javascript: "rectangleArea", python: "rectangle_area" },
    cases: [
      { caseId: "area-basic", args: [4, 5], expected: 20 },
      { caseId: "area-square", args: [3, 3], expected: 9 },
      { caseId: "area-zero", args: [0, 5], expected: 0 },
      { caseId: "area-negative", args: [-2, 5], expected: 0 },
      { caseId: "area-large", args: [12, 10], expected: 120 },
    ],
  },
  "grade-band": {
    id: "grade-band",
    functionName: { typescript: "gradeFor", javascript: "gradeFor", python: "grade_for" },
    cases: [
      { caseId: "grade-a", args: [95], expected: "A" },
      { caseId: "grade-a-edge", args: [90], expected: "A" },
      { caseId: "grade-b", args: [80], expected: "B" },
      { caseId: "grade-d-edge", args: [40], expected: "D" },
      { caseId: "grade-f", args: [39], expected: "F" },
    ],
  },
  "leap-year": {
    id: "leap-year",
    functionName: { typescript: "isLeapYear", javascript: "isLeapYear", python: "is_leap_year" },
    cases: [
      { caseId: "leap-2024", args: [2024], expected: true },
      { caseId: "leap-2023", args: [2023], expected: false },
      { caseId: "leap-2000", args: [2000], expected: true },
      { caseId: "leap-1900", args: [1900], expected: false },
      { caseId: "leap-2100", args: [2100], expected: false },
    ],
  },
  "sum-to-n": {
    id: "sum-to-n",
    functionName: { typescript: "sumTo", javascript: "sumTo", python: "sum_to" },
    cases: [
      { caseId: "sumto-4", args: [4], expected: 10 },
      { caseId: "sumto-1", args: [1], expected: 1 },
      { caseId: "sumto-0", args: [0], expected: 0 },
      { caseId: "sumto-negative", args: [-5], expected: 0 },
      { caseId: "sumto-10", args: [10], expected: 55 },
    ],
  },
  "count-digits": {
    id: "count-digits",
    functionName: { typescript: "countDigits", javascript: "countDigits", python: "count_digits" },
    cases: [
      { caseId: "digits-907", args: [907], expected: 3 },
      { caseId: "digits-zero", args: [0], expected: 1 },
      { caseId: "digits-single", args: [7], expected: 1 },
      { caseId: "digits-negative", args: [-907], expected: 3 },
      { caseId: "digits-large", args: [10000], expected: 5 },
    ],
  },
  "count-occurrences": {
    id: "count-occurrences",
    functionName: { typescript: "countOccurrences", javascript: "countOccurrences", python: "count_occurrences" },
    cases: [
      { caseId: "occ-basic", args: [[2, 5, 2, 2], 2], expected: 3 },
      { caseId: "occ-empty", args: [[], 2], expected: 0 },
      { caseId: "occ-absent", args: [[1, 3, 5], 2], expected: 0 },
      { caseId: "occ-all", args: [[7, 7, 7], 7], expected: 3 },
      { caseId: "occ-negative", args: [[-1, 0, -1], -1], expected: 2 },
    ],
  },
  "average-value": {
    id: "average-value",
    functionName: { typescript: "average", javascript: "average", python: "average" },
    cases: [
      { caseId: "avg-basic", args: [[2, 4, 6]], expected: 4 },
      { caseId: "avg-empty", args: [[]], expected: 0 },
      { caseId: "avg-single", args: [[10]], expected: 10 },
      { caseId: "avg-pair", args: [[3, 5]], expected: 4 },
      { caseId: "avg-negative", args: [[-2, 2]], expected: 0 },
    ],
  },
  "unique-values": {
    id: "unique-values",
    functionName: { typescript: "uniqueValues", javascript: "uniqueValues", python: "unique_values" },
    cases: [
      { caseId: "unique-basic", args: [[3, 1, 3, 2, 1]], expected: [3, 1, 2] },
      { caseId: "unique-empty", args: [[]], expected: [] },
      { caseId: "unique-none", args: [[1, 2, 3]], expected: [1, 2, 3] },
      { caseId: "unique-all-same", args: [[5, 5, 5]], expected: [5] },
      { caseId: "unique-negative", args: [[-1, 0, -1, 2]], expected: [-1, 0, 2] },
    ],
  },
  "is-even": {
    id: "is-even",
    functionName: { typescript: "isEven", javascript: "isEven", python: "is_even" },
    cases: [
      { caseId: "even-4", args: [4], expected: true },
      { caseId: "even-7", args: [7], expected: false },
      { caseId: "even-0", args: [0], expected: true },
      { caseId: "even-negative", args: [-6], expected: true },
      { caseId: "even-negative-odd", args: [-3], expected: false },
    ],
  },
  "max-of-three": {
    id: "max-of-three",
    functionName: { typescript: "maxOfThree", javascript: "maxOfThree", python: "max_of_three" },
    cases: [
      { caseId: "max3-middle", args: [3, 9, 5], expected: 9 },
      { caseId: "max3-tie", args: [7, 7, 2], expected: 7 },
      { caseId: "max3-first", args: [10, 2, 3], expected: 10 },
      { caseId: "max3-last", args: [1, 2, 8], expected: 8 },
      { caseId: "max3-negative", args: [-5, -2, -9], expected: -2 },
    ],
  },
  "repeat-string": {
    id: "repeat-string",
    functionName: { typescript: "repeatText", javascript: "repeatText", python: "repeat_text" },
    cases: [
      { caseId: "repeat-3", args: ["ab", 3], expected: "ababab" },
      { caseId: "repeat-0", args: ["ab", 0], expected: "" },
      { caseId: "repeat-1", args: ["x", 1], expected: "x" },
      { caseId: "repeat-negative", args: ["ab", -2], expected: "" },
      { caseId: "repeat-word", args: ["go", 2], expected: "gogo" },
    ],
  },
  "filter-positive": {
    id: "filter-positive",
    functionName: { typescript: "positives", javascript: "positives", python: "positives" },
    cases: [
      { caseId: "pos-basic", args: [[3, -1, 0, 5]], expected: [3, 5] },
      { caseId: "pos-empty", args: [[]], expected: [] },
      { caseId: "pos-none", args: [[-2, 0, -5]], expected: [] },
      { caseId: "pos-all", args: [[1, 2, 3]], expected: [1, 2, 3] },
      { caseId: "pos-mixed", args: [[0, 4, -4, 4]], expected: [4, 4] },
    ],
  },
  "running-total": {
    id: "running-total",
    functionName: { typescript: "runningTotal", javascript: "runningTotal", python: "running_total" },
    cases: [
      { caseId: "run-basic", args: [[1, 2, 3]], expected: [1, 3, 6] },
      { caseId: "run-empty", args: [[]], expected: [] },
      { caseId: "run-single", args: [[5]], expected: [5] },
      { caseId: "run-negative", args: [[10, -3, 2]], expected: [10, 7, 9] },
      { caseId: "run-zeros", args: [[0, 0, 4]], expected: [0, 0, 4] },
    ],
  },
};

export const ARENA_MISSION_IDS = ["loop-count", "array-sum", "reverse-string", "max-element", "palindrome-check", "fizzbuzz", "factorial", "count-vowels", "second-largest", "sort-array", "store-a-score", "choose-a-route", "array-basics", "function-helper", "array-walk", "swap-pair", "celsius-to-fahrenheit", "rectangle-area", "grade-band", "leap-year", "sum-to-n", "count-digits", "count-occurrences", "average-value", "unique-values", "is-even", "max-of-three", "repeat-string", "filter-positive", "running-total"] as const;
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

// Browser practice grading (not an exam): a per-submit nonce in the
// result marker stops submitted code printing a forged result line
// without knowing the nonce. Cases ship in the bundle by design for
// offline practice; no credential or payment depends on this result.
export function buildMissionHarness(missionId: string, language: CodeExecutionRequest["language"], nonce = ""): string {
  const marker = MISSION_HIDDEN_TEST_RESULT_MARKER + nonce;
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
    except Exception as __exc:
        __skillpath_results.append({"caseId": __case["caseId"], "passed": False, "error": (type(__exc).__name__ + ": " + str(__exc))[:300]})
print("${marker}" + json.dumps(__skillpath_results, separators=(",", ":")))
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
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    const message = error instanceof Error ? error.message : String(error);
    return { caseId, passed: false, error: (name + ": " + message).slice(0, 300) };
  }
});
console.log("${marker}" + JSON.stringify(__skillpathResults));
`;
}

function outputOf(result: CodeExecutionResult): string | null {
  if (result.output !== undefined) return result.output;
  if (result.stdout !== undefined) return result.stdout;
  return null;
}

/**
 * The raw error helps the learner (and feeds the error explainer), but it
 * must not leak the hidden case: exact JSON forms of the arguments and
 * expected value, and quoted string arguments, are redacted.
 */
export function redactHiddenValues(error: string, testCase: MissionHiddenTestCase): string {
  let redacted = error.slice(0, 300);
  const secrets = [JSON.stringify(testCase.args), JSON.stringify(testCase.expected)];
  for (const arg of testCase.args) {
    if (typeof arg === "string" && arg.length >= 2) secrets.push(JSON.stringify(arg), `'${arg}'`);
    if (Array.isArray(arg)) secrets.push(JSON.stringify(arg));
  }
  for (const secret of secrets) {
    if (secret && secret.length >= 2) redacted = redacted.split(secret).join("[hidden]");
  }
  return redacted;
}

export function parseMissionTestOutput(output: string, missionId: string, nonce = ""): MissionTestResult | null {
  const marker = MISSION_HIDDEN_TEST_RESULT_MARKER + nonce;
  const tests = getMissionHiddenTests(missionId);
  if (!tests) return null;
  const resultLine = output
    .split(/\r?\n/)
    .reverse()
    .find((line) => line.includes(marker));
  if (!resultLine) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(resultLine.slice(resultLine.indexOf(marker) + marker.length)) as unknown;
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
    const rawError = (item as Record<string, unknown>).error;
    cases.push({
      caseId: tests.cases[index].caseId,
      passed: (item as Record<string, boolean>).passed,
      ...(typeof rawError === "string" && rawError.length > 0
        ? { error: redactHiddenValues(rawError, tests.cases[index]) }
        : {}),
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
