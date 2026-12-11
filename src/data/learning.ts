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
  { id: "palindrome-check", title: "Same both ways", description: "Check whether a word reads the same forwards and backwards.", conceptId: "loops", estimatedMinutes: 14, difficulty: "developing" },
  { id: "fizzbuzz", title: "Fizz, Buzz, FizzBuzz", description: "Build the classic counting sequence with rules for multiples of 3 and 5.", conceptId: "conditionals", estimatedMinutes: 16, difficulty: "developing" },
  { id: "factorial", title: "Multiply it down", description: "Multiply a number by every whole number below it, down to 1.", conceptId: "loops", estimatedMinutes: 14, difficulty: "developing" },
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
  "palindrome-check": {
    id: "palindrome-check",
    badge: "LOOPS · DEVELOPING",
    challenge: "Complete isPalindrome so it returns true when text reads the same forwards and backwards. Compare letters and digits only, ignoring case, spaces, and punctuation.",
    example: "isPalindrome(\"Racecar\") → true\nisPalindrome(\"hello\") → false",
    checks: ["Keep only letters and digits, lowercased.", "Empty text counts as a palindrome."],
    functionName: { typescript: "isPalindrome", javascript: "isPalindrome", python: "is_palindrome" },
    starterCode: {
      typescript: "function isPalindrome(text: string): boolean {\n  let cleaned = \"\";\n\n  // Keep only letters and digits, lowercased.\n\n  // Compare cleaned with its reverse.\n\n  return false;\n}\n\nconsole.log(isPalindrome(\"Racecar\"));",
      javascript: "function isPalindrome(text) {\n  let cleaned = \"\";\n\n  // Keep only letters and digits, lowercased.\n\n  // Compare cleaned with its reverse.\n\n  return false;\n}\n\nconsole.log(isPalindrome(\"Racecar\"));",
      python: "def is_palindrome(text):\n    cleaned = \"\"\n\n    # Keep only letters and digits, lowercased.\n\n    # Compare cleaned with its reverse.\n\n    return False\n\nprint(is_palindrome(\"Racecar\"))",
    },
  },
  "fizzbuzz": {
    id: "fizzbuzz",
    badge: "CONDITIONALS · DEVELOPING",
    challenge: "Complete fizzBuzz so it returns the list of strings for 1 through n: multiples of 3 become \"Fizz\", multiples of 5 become \"Buzz\", multiples of both become \"FizzBuzz\", and every other number becomes its digits as a string. For n below 1, return an empty list.",
    example: "fizzBuzz(5) → [\"1\", \"2\", \"Fizz\", \"4\", \"Buzz\"]\nfizzBuzz(0) → []",
    checks: ["Check multiples of both 3 and 5 first.", "Every entry in the list is a string, including plain numbers."],
    functionName: { typescript: "fizzBuzz", javascript: "fizzBuzz", python: "fizz_buzz" },
    starterCode: {
      typescript: "function fizzBuzz(n: number): string[] {\n  const result: string[] = [];\n\n  // For each number from 1 to n, push \"Fizz\", \"Buzz\", \"FizzBuzz\", or the number as a string.\n\n  return result;\n}\n\nconsole.log(fizzBuzz(5));",
      javascript: "function fizzBuzz(n) {\n  const result = [];\n\n  // For each number from 1 to n, push \"Fizz\", \"Buzz\", \"FizzBuzz\", or the number as a string.\n\n  return result;\n}\n\nconsole.log(fizzBuzz(5));",
      python: "def fizz_buzz(n):\n    result = []\n\n    # For each number from 1 to n, append \"Fizz\", \"Buzz\", \"FizzBuzz\", or the number as a string.\n\n    return result\n\nprint(fizz_buzz(5))",
    },
  },
  "factorial": {
    id: "factorial",
    badge: "LOOPS · DEVELOPING",
    challenge: "Complete factorial so it returns n! — the product of every whole number from 1 up to n. 0! is 1. For a negative input, return -1.",
    example: "factorial(5) → 120\nfactorial(0) → 1",
    checks: ["Start the result at 1.", "Return -1 for a negative input."],
    functionName: { typescript: "factorial", javascript: "factorial", python: "factorial" },
    starterCode: {
      typescript: "function factorial(n: number): number {\n  let result = 1;\n\n  // Multiply result by each number from 2 up to n.\n  // Return -1 for a negative input.\n\n  return result;\n}\n\nconsole.log(factorial(5));",
      javascript: "function factorial(n) {\n  let result = 1;\n\n  // Multiply result by each number from 2 up to n.\n  // Return -1 for a negative input.\n\n  return result;\n}\n\nconsole.log(factorial(5));",
      python: "def factorial(n):\n    result = 1\n\n    # Multiply result by each number from 2 up to n.\n    # Return -1 for a negative input.\n\n    return result\n\nprint(factorial(5))",
    },
  },
};
