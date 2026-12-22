import { describe, expect, it } from "vitest";
import {
  buildSampleRunProgram,
  formatSampleResult,
  parseSampleRunOutput,
  SAMPLE_RUN_ARGS,
  SAMPLE_RUN_MARKER,
  sampleCallLabel,
} from "@/features/code-execution/sample-run";

describe("sample run args", () => {
  it("covers every arena mission with the public example arguments", () => {
    expect(Object.keys(SAMPLE_RUN_ARGS)).toHaveLength(30);
    expect(sampleCallLabel("loop-count", "count_down")).toBe("count_down(3)");
    expect(sampleCallLabel("loop-count", "countDown")).toBe("countDown(3)");
    expect(sampleCallLabel("array-walk", "count_above")).toBe("count_above([1,5,3,8], 4)");
    expect(sampleCallLabel("unknown-mission", "nope")).toBeNull();
  });
});

describe("buildSampleRunProgram", () => {
  it("keeps learner source first and appends the sample call (python)", () => {
    const source = "def count_down(n):\n    return [n]\n";
    const program = buildSampleRunProgram(source, "loop-count", "python", "count_down");
    expect(program?.startsWith("def count_down(n):")).toBe(true);
    expect(program).toContain(SAMPLE_RUN_MARKER);
    expect(program).toContain("count_down(*_sp_json.loads('[3]'))");
  });

  it("appends the sample call for javascript and returns null for unknown missions", () => {
    const program = buildSampleRunProgram("function countDown(n) { return [n]; }", "loop-count", "javascript", "countDown");
    expect(program).toContain("countDown(...[3])");
    expect(buildSampleRunProgram("x = 1", "unknown-mission", "python", "nope")).toBeNull();
  });
});

describe("parseSampleRunOutput", () => {
  it("separates program prints from the sample return value", () => {
    const payload = JSON.stringify({ value: "[3, 2, 1]" });
    const result = parseSampleRunOutput(`hello\n${SAMPLE_RUN_MARKER}${payload}\n`, "count_down(3)");
    expect(result?.output).toBe("hello");
    expect(result?.returnValue).toBe("[3, 2, 1]");
    expect(result?.error).toBeNull();
    expect(result && formatSampleResult(result)).toBe("Sample call: count_down(3) → [3, 2, 1]");
  });

  it("surfaces the raw error when the sample call raises", () => {
    const payload = JSON.stringify({ error: "NameError: name 'totl' is not defined (line 2)" });
    const result = parseSampleRunOutput(`${SAMPLE_RUN_MARKER}${payload}`, "count_down(3)");
    expect(result?.returnValue).toBeNull();
    expect(result?.error).toContain("NameError");
    expect(result?.error).toContain("line 2");
  });

  it("hints when nothing is returned and rejects malformed payloads", () => {
    const payload = JSON.stringify({ value: "None" });
    const result = parseSampleRunOutput(`${SAMPLE_RUN_MARKER}${payload}`, "count_down(3)");
    expect(result && formatSampleResult(result)).toContain("nothing was returned");
    expect(parseSampleRunOutput("just prints", "count_down(3)")).toBeNull();
    expect(parseSampleRunOutput(`${SAMPLE_RUN_MARKER}not json`, "count_down(3)")).toBeNull();
    expect(parseSampleRunOutput(`${SAMPLE_RUN_MARKER}{"value":1}`, "count_down(3)")).toBeNull();
  });
});
