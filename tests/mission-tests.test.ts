import { describe, expect, it, vi } from "vitest";
import { CodeExecutionProviderError, type CodeExecutionProvider } from "@/features/code-execution/contracts";
import {
  buildMissionHarness,
  getMissionHiddenTests,
  isArenaMissionId,
  MISSION_HIDDEN_TEST_RESULT_MARKER,
  parseMissionTestOutput,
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

describe("mission test registry", () => {
  it("returns hidden tests for known missions and null for unknown ones", () => {
    expect(getMissionHiddenTests("array-sum")?.id).toBe("array-sum");
    expect(getMissionHiddenTests("reverse-string")?.cases).toHaveLength(5);
    expect(getMissionHiddenTests("max-element")?.functionName.python).toBe("max_element");
    expect(getMissionHiddenTests("loop-count")).toBeNull();
    expect(getMissionHiddenTests("no-such-mission")).toBeNull();
  });

  it("recognises only the four arena mission ids", () => {
    expect(isArenaMissionId("loop-count")).toBe(true);
    expect(isArenaMissionId("array-sum")).toBe(true);
    expect(isArenaMissionId("reverse-string")).toBe(true);
    expect(isArenaMissionId("max-element")).toBe(true);
    expect(isArenaMissionId("store-a-score")).toBe(false);
    expect(isArenaMissionId(42)).toBe(false);
    expect(isArenaMissionId(undefined)).toBe(false);
  });
});
