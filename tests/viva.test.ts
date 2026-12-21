import { describe, expect, it } from "vitest";
import { evaluateVivaAnswers, generateVivaQuestions, prepareGenericVivaForSubmit, prepareVivaForSubmit, updateVivaMastery } from "@/features/viva/viva";

const solution = `function countDown(initial: number): number[] {
  const counted: number[] = [];
  for (let cursor = initial; cursor >= 1; cursor -= 1) {
    counted.push(cursor);
  }
  return counted;
}`;

describe("solution-based viva", () => {
  it("generates questions with the submitted condition, parameter, return, and collection identifiers", () => {
    const questions = generateVivaQuestions(solution);

    expect(questions).toHaveLength(3);
    expect(questions.map((question) => question.prompt)).toEqual([
      "Your code checks `cursor >= 1` in its loop. What does that condition test before each iteration, and when does the loop stop?",
      "When `initial` is 1, what does the `return counted` path return?",
      "What does your `counted` collection hold when the function finishes?",
    ]);
  });

  it("makes the viva prompts reachable on Submit without requiring an execution result", () => {
    const viva = prepareVivaForSubmit(solution);

    expect(viva.questions).toHaveLength(3);
    expect(viva.message).toBe("");
  });

  it("evaluates explanations and quotes behavior from the submitted code", () => {
    const evaluations = evaluateVivaAnswers(solution, [
      { questionId: "loop-condition", answer: "It checks cursor >= 1 and stops when cursor is below 1." },
      { questionId: "return-path", answer: "It returns the one-item array [1]." },
      { questionId: "accumulator-role", answer: "counted stores each number from initial down to 1." },
    ]);

    expect(evaluations.map((evaluation) => evaluation.score)).toEqual([1, 1, 1]);
    expect(evaluations.every((evaluation) => evaluation.evaluatedBy === "heuristic")).toBe(true);
    expect(evaluations[0].feedback).toContain("`cursor >= 1`");
    expect(evaluations[1].feedback).toContain("`return counted`");
    expect(evaluations[2].feedback).toContain("`counted`");
  });

  it("returns low scores and code-specific corrective feedback for unsupported explanations", () => {
    const evaluations = evaluateVivaAnswers(solution, [
      { questionId: "loop-condition", answer: "It loops for a while." },
      { questionId: "return-path", answer: "It returns a string." },
      { questionId: "accumulator-role", answer: "The variable is useful." },
    ]);

    expect(evaluations.map((evaluation) => evaluation.score)).toEqual([0, 0, 0]);
    expect(evaluations[0].feedback).toContain("`cursor >= 1`");
    expect(evaluations[1].feedback).toContain("`return counted`");
    expect(evaluations[2].feedback).toContain("`counted`");
  });

  it("accepts paraphrased correct explanations but rejects partial, contradictory, and empty answers", () => {
    const paraphrased = evaluateVivaAnswers(solution, [
      { questionId: "loop-condition", answer: "It keeps looping as long as the cursor is at least one, then stops when it reaches zero." },
      { questionId: "return-path", answer: "When initial equals one, the returned list contains exactly the number 1." },
      { questionId: "accumulator-role", answer: "The list accumulates every value from the initial number down through 1." },
    ]);
    const partial = evaluateVivaAnswers(solution, [
      { questionId: "loop-condition", answer: "It checks the cursor before each iteration." },
      { questionId: "return-path", answer: "It returns 1." },
      { questionId: "accumulator-role", answer: "It holds the answer." },
    ]);
    const wrong = evaluateVivaAnswers(solution, [
      { questionId: "loop-condition", answer: "It stops at one before including it." },
      { questionId: "return-path", answer: "It returns an array containing 2." },
      { questionId: "accumulator-role", answer: "It stores only the final answer, 1." },
    ]);
    const empty = evaluateVivaAnswers(solution, [
      { questionId: "loop-condition", answer: " \n " },
      { questionId: "return-path", answer: "\t " },
      { questionId: "accumulator-role", answer: "" },
    ]);

    expect(paraphrased.every((evaluation) => evaluation.score >= 0.6)).toBe(true);
    expect(partial.every((evaluation) => evaluation.score < 0.6)).toBe(true);
    expect(wrong.every((evaluation) => evaluation.score < 0.6)).toBe(true);
    expect(empty.every((evaluation) => evaluation.score < 0.6)).toBe(true);
  });

  it("parses Python loop, parameter, and return identifiers", () => {
    const python = `def count_down(first):
    values = []
    number = first
    while number >= 1:
        values.append(number)
        number -= 1
    return values`;
    const prompts = generateVivaQuestions(python).map((question) => question.prompt);

    expect(prompts[0]).toContain("`number >= 1`");
    expect(prompts[1]).toContain("`first` is 1");
    expect(prompts[2]).toContain("`values`");
  });

  it("parses a Python for-in range loop and generates questions with the range expression", () => {
    const python = `def count_down(first):
    values = []
    for i in range(first, 0, -1):
        values.append(i)
    return values`;
    const prompts = generateVivaQuestions(python).map((question) => question.prompt);

    expect(prompts).toHaveLength(3);
    expect(prompts[0]).toContain("`range(first, 0, -1)`");
    expect(prompts[1]).toContain("`first` is 1");
    expect(prompts[2]).toContain("`values`");
  });

  it("generates questions for a Python for-in loop over a collection", () => {
    const python = `def show_all(values):
    seen = []
    for x in values:
        seen.append(x)
    return seen`;
    const questions = generateVivaQuestions(python);

    expect(questions.length).toBeGreaterThan(0);
    expect(questions.map((question) => question.id)).toContain("loop-condition");
    expect(questions[0].prompt).toContain("`values`");
  });

  it("falls back to generic return and collection questions when no loop can be identified", () => {
    const noLoop = `def pick_first(values):
    picked = []
    picked.append(values[0])
    return picked`;
    const viva = prepareVivaForSubmit(noLoop);

    expect(viva.questions.map((question) => question.id)).toEqual(["return-path", "accumulator-role"]);
    expect(viva.message).toContain("could not identify the loop");
    expect(viva.questions.length).toBeGreaterThan(0);
  });

  it("still returns no questions when neither a loop nor a return path can be identified", () => {
    const viva = prepareVivaForSubmit("x = 1");

    expect(viva.questions).toEqual([]);
    expect(viva.message).toBe("Could not identify the loop, return path, and collection in your code to generate explanation questions.");
  });

  it("feeds viva understanding into the loops BKT update", () => {
    const priorMastery = [{ conceptId: "loops", probability: 0.5 }];
    const highUnderstanding = updateVivaMastery(priorMastery, [
      { questionId: "loop-condition", score: 1, feedback: "understood", evaluatedBy: "heuristic" },
      { questionId: "return-path", score: 1, feedback: "understood", evaluatedBy: "heuristic" },
      { questionId: "accumulator-role", score: 0, feedback: "review", evaluatedBy: "heuristic" },
    ]);
    const lowUnderstanding = updateVivaMastery(priorMastery, [
      { questionId: "loop-condition", score: 0, feedback: "review", evaluatedBy: "heuristic" },
      { questionId: "return-path", score: 0, feedback: "review", evaluatedBy: "heuristic" },
      { questionId: "accumulator-role", score: 0, feedback: "review", evaluatedBy: "heuristic" },
    ]);

    expect(highUnderstanding.understandingScore).toBeCloseTo(2 / 3);
    expect(highUnderstanding.mastery.find((item) => item.conceptId === "loops")?.probability)
      .toBeGreaterThan(priorMastery[0].probability);
    expect(lowUnderstanding.mastery.find((item) => item.conceptId === "loops")?.probability)
      .toBeLessThan(priorMastery[0].probability);
  });

  it("credits the submitted mission's concepts, not always loops", () => {
    const evaluations = [
      { questionId: "return-path", score: 1, feedback: "understood", evaluatedBy: "heuristic" as const },
      { questionId: "accumulator-role", score: 1, feedback: "understood", evaluatedBy: "heuristic" as const },
    ];
    const arraysViva = updateVivaMastery(
      [{ conceptId: "loops", probability: 0.5 }],
      evaluations,
      new Date("2026-01-01T00:00:00Z"),
      false,
      ["arrays"],
    );
    expect(arraysViva.mastery.find((item) => item.conceptId === "arrays")?.probability).toBeGreaterThan(0.2);
    expect(arraysViva.mastery.find((item) => item.conceptId === "loops")?.probability).toBe(0.5);

    const multiConcept = updateVivaMastery([], evaluations, new Date("2026-01-01T00:00:00Z"), false, ["loops", "conditionals"]);
    expect(multiConcept.mastery.map((item) => item.conceptId).sort()).toEqual(["conditionals", "loops"]);
  });

  it("does not apply another BKT update after this mission's viva was counted", () => {
    const previous = [{ conceptId: "loops", probability: 0.5 }];
    const duplicate = updateVivaMastery(previous, [
      { questionId: "loop-condition", score: 1, feedback: "understood", evaluatedBy: "heuristic" },
    ], new Date("2026-01-01T00:00:00Z"), true);

    expect(duplicate.masteryCounted).toBe(false);
    expect(duplicate.mastery).toEqual(previous);
  });
});

describe("generic reflection viva", () => {
  it("asks return and collection questions for a JavaScript array-sum loop", () => {
    const jsSum = `function sumArray(values) {
  let total = 0;
  for (let i = 0; i < values.length; i++) {
    total += values[i];
  }
  return total;
}`;
    const viva = prepareGenericVivaForSubmit(jsSum);

    expect(viva.questions.map((question) => question.id)).toEqual(["return-path", "accumulator-role"]);
    expect(viva.questions[0].prompt).toContain("`return total`");
    expect(viva.questions[1].prompt).toContain("`total`");
    expect(viva.message).toContain("for reflection");
  });

  it("asks return and collection questions for a TypeScript reverse-string loop", () => {
    const tsReverse = `function reverseString(text: string): string {
  let reversed = "";
  for (let i = text.length - 1; i >= 0; i--) {
    reversed += text[i];
  }
  return reversed;
}`;
    const viva = prepareGenericVivaForSubmit(tsReverse);

    expect(viva.questions).toHaveLength(2);
    expect(viva.questions[0].prompt).toContain("`return reversed`");
    expect(viva.questions[1].prompt).toContain("`reversed`");
  });

  it("asks return and collection questions for a Python max-element loop", () => {
    const pythonMax = `def max_element(values):
    largest = values[0]
    for value in values:
        if value > largest:
            largest = value
    return largest`;
    const viva = prepareGenericVivaForSubmit(pythonMax);

    expect(viva.questions).toHaveLength(2);
    expect(viva.questions[0].prompt).toContain("`return largest`");
    expect(viva.questions[1].prompt).toContain("`largest`");
  });


  it("asks return and collection questions for a JavaScript palindrome-check loop", () => {
    const jsPalindrome = `function isPalindrome(text) {
  let cleaned = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i].toLowerCase();
    if ((ch >= "a" && ch <= "z") || (ch >= "0" && ch <= "9")) {
      cleaned += ch;
    }
  }
  let reversed = "";
  for (let i = cleaned.length - 1; i >= 0; i--) {
    reversed += cleaned[i];
  }
  return cleaned === reversed;
}`;
    const viva = prepareGenericVivaForSubmit(jsPalindrome);

    expect(viva.questions).toHaveLength(2);
    expect(viva.questions[0].prompt).toContain("`return cleaned === reversed`");
    expect(viva.questions[1].prompt).toContain("`cleaned`");
    expect(viva.message).toContain("for reflection");
  });

  it("asks return and collection questions for a TypeScript fizzbuzz loop", () => {
    const tsFizzBuzz = `function fizzBuzz(n: number): string[] {
  const result: string[] = [];
  for (let i = 1; i <= n; i++) {
    if (i % 15 === 0) {
      result.push("FizzBuzz");
    } else if (i % 3 === 0) {
      result.push("Fizz");
    } else if (i % 5 === 0) {
      result.push("Buzz");
    } else {
      result.push(String(i));
    }
  }
  return result;
}`;
    const viva = prepareGenericVivaForSubmit(tsFizzBuzz);

    expect(viva.questions).toHaveLength(2);
    expect(viva.questions[0].prompt).toContain("`return result`");
    expect(viva.questions[1].prompt).toContain("`result`");
    expect(viva.message).toContain("for reflection");
  });

  it("asks return and collection questions for a Python factorial loop", () => {
    const pythonFactorial = `def factorial(n):
    result = 1
    if n < 0:
        result = -1
    else:
        for i in range(2, n + 1):
            result *= i
    return result`;
    const viva = prepareGenericVivaForSubmit(pythonFactorial);

    expect(viva.questions).toHaveLength(2);
    expect(viva.questions[0].prompt).toContain("`return result`");
    expect(viva.questions[1].prompt).toContain("`result`");
    expect(viva.message).toContain("for reflection");
  });

  it("asks return and collection questions for a JavaScript count-vowels loop", () => {
    const jsCountVowels = `function countVowels(text) {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i].toLowerCase();
    if (ch === "a" || ch === "e" || ch === "i" || ch === "o" || ch === "u") {
      count += 1;
    }
  }
  return count;
}`;
    const viva = prepareGenericVivaForSubmit(jsCountVowels);

    expect(viva.questions).toHaveLength(2);
    expect(viva.questions[0].prompt).toContain("`return count`");
    expect(viva.questions[1].prompt).toContain("`count`");
    expect(viva.message).toContain("for reflection");
  });

  it("asks return and collection questions for a TypeScript second-largest loop", () => {
    const tsSecondLargest = `function secondLargest(values: number[]): number | null {
  let largest = -Infinity;
  let second: number | null = null;
  for (let i = 0; i < values.length; i++) {
    if (values[i] > largest) {
      second = largest === -Infinity ? null : largest;
      largest = values[i];
    } else if (values[i] < largest && (second === null || values[i] > second)) {
      second = values[i];
    }
  }
  return second;
}`;
    const viva = prepareGenericVivaForSubmit(tsSecondLargest);

    expect(viva.questions).toHaveLength(2);
    expect(viva.questions[0].prompt).toContain("`return second`");
    expect(viva.questions[1].prompt).toContain("`second`");
    expect(viva.message).toContain("for reflection");
  });

  it("asks return and collection questions for a Python sort-array call", () => {
    const pythonSortArray = `def sort_array(values):
    sorted_values = sorted(values)
    return sorted_values`;
    const viva = prepareGenericVivaForSubmit(pythonSortArray);

    expect(viva.questions).toHaveLength(2);
    expect(viva.questions[0].prompt).toContain("`return sorted_values`");
    expect(viva.questions[1].prompt).toContain("`sorted_values`");
    expect(viva.message).toContain("for reflection");
  });

  it("asks return and collection questions for a Python count-above walk", () => {
    const pythonCountAbove = `def count_above(values, limit):
    count = 0
    for value in values:
        if value > limit:
            count += 1
    return count`;
    const viva = prepareGenericVivaForSubmit(pythonCountAbove);

    expect(viva.questions).toHaveLength(2);
    expect(viva.questions[0].prompt).toContain("`return count`");
    expect(viva.questions[1].prompt).toContain("`count`");
    expect(viva.message).toContain("for reflection");
  });

  it("asks return and collection questions for a Python factorial with an early guard return", () => {
    const pythonFactorial = `def factorial(n):
    if n < 0:
        return -1
    result = 1
    for i in range(2, n + 1):
        result *= i
    return result`;
    const viva = prepareGenericVivaForSubmit(pythonFactorial);

    expect(viva.questions).toHaveLength(2);
    expect(viva.questions[0].prompt).toContain("`return result`");
    expect(viva.questions[1].prompt).toContain("`result`");
    expect(viva.message).toContain("for reflection");
  });

  it("asks return and collection questions for a JavaScript accumulator with an early guard return", () => {
    const jsFactorial = `function factorial(n) {
  if (n < 0) {
    return -1;
  }
  let result = 1;
  for (let i = 2; i <= n; i++) {
    result *= i;
  }
  return result;
}`;
    const viva = prepareGenericVivaForSubmit(jsFactorial);

    expect(viva.questions).toHaveLength(2);
    expect(viva.questions[0].prompt).toContain("`return result`");
    expect(viva.questions[1].prompt).toContain("`result`");
    expect(viva.message).toContain("for reflection");
  });

  it("returns no questions when the only return is a literal guard value", () => {
    const viva = prepareGenericVivaForSubmit(`def factorial(n):
    if n < 0:
        return -1`);

    expect(viva.questions).toEqual([]);
    expect(viva.message).toBe("Could not identify the return path and collection in your code to generate explanation questions.");
  });

  it("returns no questions when no return path can be identified", () => {
    const viva = prepareGenericVivaForSubmit("x = 1");

    expect(viva.questions).toEqual([]);
    expect(viva.message).toBe("Could not identify the return path and collection in your code to generate explanation questions.");
  });
});

describe("JavaScript and TypeScript loop viva", () => {
  it("generates 3 questions for a JavaScript countDown for loop", () => {
    const jsCountDown = `function countDown(initial) {
  const counted = [];
  for (let cursor = initial; cursor >= 1; cursor -= 1) {
    counted.push(cursor);
  }
  return counted;
}`;
    const questions = generateVivaQuestions(jsCountDown);

    expect(questions).toHaveLength(3);
    expect(questions[0].prompt).toContain("`cursor >= 1`");
    expect(questions[1].prompt).toContain("`return counted`");
    expect(questions[2].prompt).toContain("`counted`");
  });

  it("generates 3 questions for a TypeScript countDown while loop", () => {
    const tsWhile = `function countDown(initial: number): number[] {
  const counted: number[] = [];
  let cursor = initial;
  while (cursor >= 1) {
    counted.push(cursor);
    cursor -= 1;
  }
  return counted;
}`;
    const questions = generateVivaQuestions(tsWhile);

    expect(questions).toHaveLength(3);
    expect(questions[0].prompt).toContain("`cursor >= 1`");
    expect(questions[1].prompt).toContain("`return counted`");
    expect(questions[2].prompt).toContain("`counted`");
  });
});

describe("generic viva scoring and recursive solutions", () => {
  const pythonRecursiveFactorial = `def factorial(n):
    if n < 0:
        return -1
    if n <= 1:
        return 1
    return n * factorial(n - 1)`;

  const jsRecursiveFactorial = `function factorial(n) {
  if (n < 0) {
    return -1;
  }
  if (n <= 1) {
    return 1;
  }
  return n * factorial(n - 1);
}`;

  it("asks base-case and recursive-step questions for a Python recursive factorial", () => {
    const viva = prepareGenericVivaForSubmit(pythonRecursiveFactorial);

    expect(viva.questions.map((question) => question.id)).toEqual(["base-case", "recursive-step"]);
    expect(viva.questions[0].prompt).toContain("`return 1`");
    expect(viva.questions[1].prompt).toContain("`return n * factorial(n - 1)`");
    expect(viva.questions[1].prompt).toContain("`factorial(...)`");
    expect(viva.message).toContain("for reflection");
  });

  it("asks base-case and recursive-step questions for a JavaScript recursive factorial", () => {
    const viva = prepareGenericVivaForSubmit(jsRecursiveFactorial);

    expect(viva.questions.map((question) => question.id)).toEqual(["base-case", "recursive-step"]);
    expect(viva.questions[0].prompt).toContain("`return 1`");
    expect(viva.questions[1].prompt).toContain("`factorial(...)`");
  });

  it("asks recursive questions for a ternary recursive return with no separate base return", () => {
    const viva = prepareGenericVivaForSubmit(`function factorial(n) {
  return n <= 1 ? 1 : n * factorial(n - 1);
}`);

    expect(viva.questions.map((question) => question.id)).toEqual(["base-case", "recursive-step"]);
    expect(viva.questions[0].prompt).toContain("Which input stops the recursion");
  });

  it("scores generic return and collection answers for an accumulator solution", () => {
    const pythonFactorial = `def factorial(n):
    if n < 0:
        return -1
    result = 1
    for i in range(2, n + 1):
        result *= i
    return result`;
    const evaluations = evaluateVivaAnswers(pythonFactorial, [
      { questionId: "return-path", answer: "It returns result, the finished factorial value, to the caller." },
      { questionId: "accumulator-role", answer: "result holds the running product and keeps building up each multiplication." },
    ]);

    expect(evaluations.map((evaluation) => evaluation.score)).toEqual([1, 1]);
    expect(evaluations.every((evaluation) => evaluation.evaluatedBy === "heuristic")).toBe(true);
    expect(evaluations[0].feedback).toContain("`return result`");
    expect(evaluations[1].feedback).toContain("`result`");
  });

  it("gives low generic scores and corrective feedback for vague answers", () => {
    const evaluations = evaluateVivaAnswers(jsRecursiveFactorial, [
      { questionId: "base-case", answer: "It just works." },
      { questionId: "recursive-step", answer: "The function is useful." },
    ]);

    expect(evaluations.map((evaluation) => evaluation.score)).toEqual([0, 0]);
    expect(evaluations[0].feedback).toContain("`return 1`");
    expect(evaluations[1].feedback).toContain("`factorial(...)`");
  });

  it("scores base-case and recursive-step answers for a recursive solution", () => {
    const evaluations = evaluateVivaAnswers(pythonRecursiveFactorial, [
      { questionId: "base-case", answer: "When n reaches 1 or below, the recursion stops and returns 1." },
      { questionId: "recursive-step", answer: "factorial(n - 1) returns the smaller factorial, and the code multiplies it by n to build the result." },
    ]);

    expect(evaluations.map((evaluation) => evaluation.score)).toEqual([1, 1]);
    expect(evaluations.every((evaluation) => evaluation.evaluatedBy === "heuristic")).toBe(true);
  });

  it("still returns no questions and refuses scoring for unidentifiable code", () => {
    const viva = prepareGenericVivaForSubmit("x = 1");

    expect(viva.questions).toEqual([]);
    expect(() => evaluateVivaAnswers("x = 1", [
      { questionId: "return-path", answer: "It returns the value." },
      { questionId: "accumulator-role", answer: "It holds the result." },
    ])).toThrow(TypeError);
  });
});
