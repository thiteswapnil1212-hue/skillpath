import type { LearningMission } from "@/types/domain";

export const LEARNING_MISSIONS: LearningMission[] = [
  { id: "store-a-score", title: "Keep a score", description: "Give a value a name and update it as the score changes.", conceptId: "variables", estimatedMinutes: 8, difficulty: "starter" },
  { id: "choose-a-route", title: "Choose a route", description: "Use a condition to choose which action to take.", conceptId: "conditionals", estimatedMinutes: 9, difficulty: "starter" },
  { id: "loop-count", title: "Count it down", description: "Use a loop to keep score as a counter changes.", conceptId: "loops", estimatedMinutes: 12, difficulty: "starter" },
  { id: "array-basics", title: "A list of favorites", description: "Build a small array and pick out the values you need.", conceptId: "arrays", estimatedMinutes: 10, difficulty: "starter" },
  { id: "function-helper", title: "Make a helper", description: "Turn repeated steps into a reusable function.", conceptId: "functions", estimatedMinutes: 14, difficulty: "developing" },
  { id: "array-walk", title: "Walk the collection", description: "Combine arrays and loops to summarize a list.", conceptId: "array-iteration", estimatedMinutes: 18, difficulty: "developing" },
  { id: "array-sum", title: "Add them up", description: "Walk a list and keep a running total.", conceptId: "array-iteration", estimatedMinutes: 15, difficulty: "developing" },
  { id: "reverse-string", title: "Read it backwards", description: "Build a string one character at a time, in reverse.", conceptId: "loops", estimatedMinutes: 14, difficulty: "developing" },
  { id: "max-element", title: "Find the biggest", description: "Compare each value in a list and keep the largest.", conceptId: "array-iteration", estimatedMinutes: 15, difficulty: "developing" },
];

export interface ArenaMissionDetail {
  id: string;
  badge: string;
  challenge: string;
  example: string;
  checks: string[];
  functionName: { typescript: string; javascript: string; python: string };
  starterCode: { typescript: string; javascript: string; python: string };
}

/**
 * Arena-only details (challenge text, examples, starter code) for the
 * missions the coding arena can actually run with hidden tests. Missions
 * without an entry here do not appear in the arena picker.
 */
export const ARENA_MISSION_DETAILS: Record<string, ArenaMissionDetail> = {
  "loop-count": {
    id: "loop-count",
    badge: "LOOPS · STARTER",
    challenge: "Complete countDown so it returns all whole numbers from start down to 1.",
    example: "countDown(3) → [3, 2, 1]\ncountDown(1) → [1]",
    checks: ["Start at the input value.", "Include 1, then stop."],
    functionName: { typescript: "countDown", javascript: "countDown", python: "count_down" },
    starterCode: {
      typescript: "function countDown(start: number): number[] {\n  const values: number[] = [];\n\n  // Add each number from start down to 1.\n\n  return values;\n}\n\nconsole.log(countDown(3));",
      javascript: "function countDown(start) {\n  const values = [];\n\n  // Add each number from start down to 1.\n\n  return values;\n}\n\nconsole.log(countDown(3));",
      python: "def count_down(start):\n    values = []\n\n    # Add each number from start down to 1.\n\n    return values\n\nprint(count_down(3))",
    },
  },
  "array-sum": {
    id: "array-sum",
    badge: "ARRAYS · DEVELOPING",
    challenge: "Complete sumArray so it returns the total of all numbers in values.",
    example: "sumArray([1, 2, 3]) → 6\nsumArray([]) → 0",
    checks: ["Start the total at 0.", "Add every value in the list, including negatives and zero."],
    functionName: { typescript: "sumArray", javascript: "sumArray", python: "sum_array" },
    starterCode: {
      typescript: "function sumArray(values: number[]): number {\n  let total = 0;\n\n  // Add each number in values to total.\n\n  return total;\n}\n\nconsole.log(sumArray([1, 2, 3]));",
      javascript: "function sumArray(values) {\n  let total = 0;\n\n  // Add each number in values to total.\n\n  return total;\n}\n\nconsole.log(sumArray([1, 2, 3]));",
      python: "def sum_array(values):\n    total = 0\n\n    # Add each number in values to total.\n\n    return total\n\nprint(sum_array([1, 2, 3]))",
    },
  },
  "reverse-string": {
    id: "reverse-string",
    badge: "LOOPS · DEVELOPING",
    challenge: "Complete reverseString so it returns text with its characters in reverse order.",
    example: "reverseString(\"hello\") → \"olleh\"\nreverseString(\"\") → \"\"",
    checks: ["Start with an empty result.", "Every character must appear exactly once, in reverse order."],
    functionName: { typescript: "reverseString", javascript: "reverseString", python: "reverse_string" },
    starterCode: {
      typescript: "function reverseString(text: string): string {\n  let reversed = \"\";\n\n  // Build the reversed text one character at a time.\n\n  return reversed;\n}\n\nconsole.log(reverseString(\"hello\"));",
      javascript: "function reverseString(text) {\n  let reversed = \"\";\n\n  // Build the reversed text one character at a time.\n\n  return reversed;\n}\n\nconsole.log(reverseString(\"hello\"));",
      python: "def reverse_string(text):\n    reversed_text = \"\"\n\n    # Build the reversed text one character at a time.\n\n    return reversed_text\n\nprint(reverse_string(\"hello\"))",
    },
  },
  "max-element": {
    id: "max-element",
    badge: "ARRAYS · DEVELOPING",
    challenge: "Complete maxElement so it returns the largest number in values.",
    example: "maxElement([3, 1, 4]) → 4\nmaxElement([-5, -2]) → -2",
    checks: ["Start with the first value.", "Every hidden case has at least one value — empty lists are not tested."],
    functionName: { typescript: "maxElement", javascript: "maxElement", python: "max_element" },
    starterCode: {
      typescript: "function maxElement(values: number[]): number {\n  let largest = values[0];\n\n  // Compare each value with largest and keep the bigger one.\n\n  return largest;\n}\n\nconsole.log(maxElement([3, 1, 4]));",
      javascript: "function maxElement(values) {\n  let largest = values[0];\n\n  // Compare each value with largest and keep the bigger one.\n\n  return largest;\n}\n\nconsole.log(maxElement([3, 1, 4]));",
      python: "def max_element(values):\n    largest = values[0]\n\n    # Compare each value with largest and keep the bigger one.\n\n    return largest\n\nprint(max_element([3, 1, 4]))",
    },
  },
};
