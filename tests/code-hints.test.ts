import { describe, expect, it } from "vitest";
import { detectCodeHints } from "@/features/code-execution/code-hints";

describe("detectCodeHints (JavaScript/TypeScript)", () => {
  it("spots assignment inside a condition", () => {
    const hints = detectCodeHints("function f(x) {\n  if (x = 5) {\n    return x;\n  }\n  return 0;\n}", "javascript", "f");
    expect(hints.some((hint) => hint.id === "assignment-in-condition" && hint.line === 2)).toBe(true);
  });

  it("does not flag === comparison", () => {
    const hints = detectCodeHints("function f(x) {\n  if (x === 5) {\n    return x;\n  }\n  return 0;\n}", "javascript", "f");
    expect(hints.some((hint) => hint.id === "assignment-in-condition")).toBe(false);
  });

  it("spots off-by-one with <= length", () => {
    const source = "function sumArray(values) {\n  let total = 0;\n  for (let i = 0; i <= values.length; i++) {\n    total += values[i];\n  }\n  return total;\n}";
    const hints = detectCodeHints(source, "javascript", "sumArray");
    expect(hints.some((hint) => hint.id === "off-by-one-length" && hint.line === 3)).toBe(true);
  });

  it("spots a while loop that never updates its variable", () => {
    const source = "function countDown(n) {\n  const result = [];\n  while (n > 0) {\n    result.push(n);\n  }\n  return result;\n}";
    const hints = detectCodeHints(source, "javascript", "countDown");
    expect(hints.some((hint) => hint.id === "while-without-update")).toBe(true);
  });

  it("spots missing return and unused variable", () => {
    const source = "function greet(name) {\n  let message = \"Hello\";\n  console.log(name);\n}";
    const hints = detectCodeHints(source, "javascript", "greet");
    expect(hints.some((hint) => hint.id === "missing-return")).toBe(true);
    expect(hints.some((hint) => hint.id === "unused-variable")).toBe(true);
  });

  it("stays quiet on a correct solution", () => {
    const source = "function countDown(n) {\n  const result = [];\n  while (n > 0) {\n    result.push(n);\n    n = n - 1;\n  }\n  return result;\n}\nconsole.log(countDown(3));";
    expect(detectCodeHints(source, "javascript", "countDown")).toEqual([]);
  });
});

describe("detectCodeHints (Python)", () => {
  it("spots = in a condition and a missing colon", () => {
    const source = "def route_for(distance):\n    if distance = 1\n        return \"walk\"\n    return \"bus\"";
    const hints = detectCodeHints(source, "python", "route_for");
    expect(hints.some((hint) => hint.id === "assignment-in-condition" && hint.line === 2)).toBe(true);
    expect(hints.some((hint) => hint.id === "missing-colon" && hint.line === 2)).toBe(true);
  });

  it("spots print instead of return", () => {
    const source = "def greet(name):\n    print(\"Hello, \" + name)";
    const hints = detectCodeHints(source, "python", "greet");
    expect(hints.some((hint) => hint.id === "missing-return" && hint.message.includes("prints"))).toBe(true);
  });

  it("spots return inside a loop", () => {
    const source = "def sum_array(values):\n    total = 0\n    for value in values:\n        total = total + value\n        return total";
    const hints = detectCodeHints(source, "python", "sum_array");
    expect(hints.some((hint) => hint.id === "return-inside-loop" && hint.line === 5)).toBe(true);
  });

  it("spots a while loop without update", () => {
    const source = "def count_down(n):\n    result = []\n    while n > 0:\n        result.append(n)\n    return result";
    const hints = detectCodeHints(source, "python", "count_down");
    expect(hints.some((hint) => hint.id === "while-without-update")).toBe(true);
  });

  it("stays quiet on a correct solution", () => {
    const source = "def count_down(n):\n    result = []\n    while n > 0:\n        result.append(n)\n        n = n - 1\n    return result\n\nprint(count_down(3))";
    expect(detectCodeHints(source, "python", "count_down")).toEqual([]);
  });
});
