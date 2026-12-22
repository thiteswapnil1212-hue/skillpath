import { describe, expect, it } from "vitest";
import { explainError, extractErrorLine } from "@/features/code-execution/error-explainer";

describe("explainError (Python)", () => {
  it("explains NameError with its line", () => {
    const raw = 'Traceback (most recent call last):\n  File "<exec>", line 4, in <module>\nNameError: name \'totl\' is not defined';
    const explanation = explainError(raw, "python");
    expect(explanation?.kind).toBe("NameError");
    expect(explanation?.line).toBe(4);
    expect(explanation?.check.length).toBeGreaterThan(0);
  });

  it("explains SyntaxError and IndentationError distinctly", () => {
    expect(explainError("SyntaxError: expected ':'", "python")?.kind).toBe("SyntaxError");
    expect(explainError("IndentationError: unexpected indent", "python")?.kind).toBe("IndentationError");
  });

  it("covers the common Python error kinds", () => {
    const cases: [string, string][] = [
      ["TypeError: can only concatenate str (not \"int\") to str", "TypeError"],
      ["IndexError: list index out of range", "IndexError"],
      ["ZeroDivisionError: division by zero", "ZeroDivisionError"],
      ["ValueError: invalid literal for int() with base 10: 'abc'", "ValueError"],
      ["AttributeError: 'int' object has no attribute 'append'", "AttributeError"],
      ["EOFError: EOF when reading a line", "EOFError"],
      ["RecursionError: maximum recursion depth exceeded", "RecursionError"],
    ];
    for (const [raw, kind] of cases) {
      expect(explainError(raw, "python")?.kind, raw).toBe(kind);
    }
  });
});

describe("explainError (JavaScript)", () => {
  it("covers the common JS error kinds", () => {
    const cases: [string, string][] = [
      ["ReferenceError: totl is not defined", "ReferenceError"],
      ["TypeError: values.puh is not a function", "TypeError"],
      ["TypeError: Cannot read properties of undefined (reading 'length')", "TypeError"],
      ["SyntaxError: Unexpected token '}'", "SyntaxError"],
      ["RangeError: Maximum call stack size exceeded", "RangeError"],
    ];
    for (const [raw, kind] of cases) {
      expect(explainError(raw, "javascript")?.kind, raw).toBe(kind);
    }
  });

  it("does not apply Python rules to JavaScript or vice versa", () => {
    expect(explainError("IndentationError: unexpected indent", "javascript")).toBeNull();
    expect(explainError("RangeError: Maximum call stack size exceeded", "python")).toBeNull();
  });
});

describe("explainError fallback", () => {
  it("returns null for unknown or empty errors", () => {
    expect(explainError("Something completely unexpected happened", "python")).toBeNull();
    expect(explainError("", "python")).toBeNull();
    expect(explainError("   ", "javascript")).toBeNull();
  });

  it("extracts line numbers from common formats", () => {
    expect(extractErrorLine('File "<exec>", line 12, in <module>')).toBe(12);
    expect(extractErrorLine("at eval (<anonymous>:3:9)")).toBe(3);
    expect(extractErrorLine("no line here")).toBeNull();
  });
});
