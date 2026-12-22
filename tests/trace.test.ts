import { describe, expect, it } from "vitest";
import {
  buildTraceProgram,
  MAX_TRACE_STEPS,
  parseTraceOutput,
  TRACE_MARKER,
  TRACE_SAMPLE_CALLS,
  traceSampleCall,
} from "@/features/code-execution/trace";

describe("trace sample calls", () => {
  it("covers every arena mission with a public sample call", () => {
    expect(Object.keys(TRACE_SAMPLE_CALLS)).toHaveLength(30);
    expect(traceSampleCall("loop-count")).toBe("count_down(3)");
    expect(traceSampleCall("array-walk")).toBe("count_above([1, 5, 3, 8], 4)");
    expect(traceSampleCall("unknown-mission")).toBeNull();
  });
});

describe("buildTraceProgram", () => {
  it("keeps learner source first so line numbers match the editor", () => {
    const source = "def count_down(n):\n    return [n]\n";
    const program = buildTraceProgram(source, "count_down(3)");
    expect(program.startsWith("def count_down(n):")).toBe(true);
    expect(program).toContain("settrace");
    expect(program).toContain("count_down(3)");
    expect(program).toContain(String(MAX_TRACE_STEPS));
  });
});

describe("parseTraceOutput", () => {
  it("splits program output from the trace payload", () => {
    const payload = JSON.stringify({
      steps: [
        { line: 2, variables: { n: "3" } },
        { line: 3, variables: { n: "3", result: "[]" } },
      ],
      returnValue: "[3, 2, 1]",
      truncated: false,
      error: null,
    });
    const result = parseTraceOutput(`[3, 2, 1]\n${TRACE_MARKER}${payload}\n`, "count_down(3)");
    expect(result).not.toBeNull();
    expect(result?.output).toBe("[3, 2, 1]");
    expect(result?.steps).toHaveLength(2);
    expect(result?.returnValue).toBe("[3, 2, 1]");
    expect(result?.truncated).toBe(false);
    expect(result?.error).toBeNull();
    expect(result?.sampleCall).toBe("count_down(3)");
  });

  it("reports truncation and errors honestly", () => {
    const payload = JSON.stringify({
      steps: [{ line: 2, variables: {} }],
      returnValue: null,
      truncated: true,
      error: "ZeroDivisionError: division by zero",
    });
    const result = parseTraceOutput(`${TRACE_MARKER}${payload}`, "factorial(5)");
    expect(result?.truncated).toBe(true);
    expect(result?.error).toContain("ZeroDivisionError");
    expect(result?.returnValue).toBeNull();
  });

  it("returns null when no valid payload is present", () => {
    expect(parseTraceOutput("just prints", "count_down(3)")).toBeNull();
    expect(parseTraceOutput(`${TRACE_MARKER}not json`, "count_down(3)")).toBeNull();
    expect(parseTraceOutput(`${TRACE_MARKER}{"steps":"nope"}`, "count_down(3)")).toBeNull();
  });

  it("caps steps at the trace limit", () => {
    const steps = Array.from({ length: MAX_TRACE_STEPS + 50 }, (_, index) => ({ line: index + 1, variables: {} }));
    const payload = JSON.stringify({ steps, returnValue: null, truncated: true, error: null });
    const result = parseTraceOutput(`${TRACE_MARKER}${payload}`, "count_down(3)");
    expect(result?.steps).toHaveLength(MAX_TRACE_STEPS);
  });
});
