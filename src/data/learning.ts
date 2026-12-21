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
  { id: "count-vowels", title: "Count the vowels", description: "Walk a string and count how many vowels it holds.", conceptId: "loops", estimatedMinutes: 12, difficulty: "developing" },
  { id: "second-largest", title: "Second biggest", description: "Find the second largest distinct value in a list.", conceptId: "array-iteration", estimatedMinutes: 16, difficulty: "developing" },
  { id: "sort-array", title: "Put them in order", description: "Return a new list with the numbers sorted smallest to largest.", conceptId: "array-iteration", estimatedMinutes: 15, difficulty: "developing" },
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
 * Display titles for concept ids. Matches the titles learners already see
 * on the concept map (CONCEPT_GRAPH). Unknown ids (e.g. teacher-entered
 * topic tags) fall back to a humanised form instead of the raw id.
 */
export const CONCEPT_TITLES: Record<string, string> = {
  variables: "Variables & values",
  conditionals: "Conditionals",
  loops: "Loops",
  arrays: "Arrays",
  functions: "Functions",
  "array-iteration": "Array iteration",
};

export function conceptTitle(conceptId: string): string {
  const known = CONCEPT_TITLES[conceptId];
  if (known) return known;
  return conceptId
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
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
  "count-vowels": {
    id: "count-vowels",
    badge: "LOOPS · DEVELOPING",
    challenge: "Complete countVowels so it returns how many vowels (a, e, i, o, u) appear in text. Count both upper- and lowercase vowels. The letter y is not a vowel, and an empty text has 0 vowels.",
    example: "countVowels(\"hello\") → 2\ncountVowels(\"AEIOU\") → 5",
    checks: ["Count a, e, i, o, u in both cases.", "y is not a vowel; empty text counts as 0."],
    functionName: { typescript: "countVowels", javascript: "countVowels", python: "count_vowels" },
    starterCode: {
      typescript: "function countVowels(text: string): number {\n  let count = 0;\n\n  // Count each a, e, i, o, u in text, in either case.\n\n  return count;\n}\n\nconsole.log(countVowels(\"hello\"));",
      javascript: "function countVowels(text) {\n  let count = 0;\n\n  // Count each a, e, i, o, u in text, in either case.\n\n  return count;\n}\n\nconsole.log(countVowels(\"hello\"));",
      python: "def count_vowels(text):\n    count = 0\n\n    # Count each a, e, i, o, u in text, in either case.\n\n    return count\n\nprint(count_vowels(\"hello\"))",
    },
  },
  "second-largest": {
    id: "second-largest",
    badge: "ARRAYS · DEVELOPING",
    challenge: "Complete secondLargest so it returns the second largest distinct value in values. Duplicates of the largest value do not count — [5, 5, 4] returns 4. When fewer than two distinct values exist, return null.",
    example: "secondLargest([3, 1, 4]) → 3\nsecondLargest([5, 5, 4]) → 4",
    checks: ["Duplicates of the largest value do not count.", "Fewer than two distinct values returns null."],
    functionName: { typescript: "secondLargest", javascript: "secondLargest", python: "second_largest" },
    starterCode: {
      typescript: "function secondLargest(values: number[]): number | null {\n  let largest = -Infinity;\n  let second: number | null = null;\n\n  // Track the largest and second largest distinct values.\n\n  return second;\n}\n\nconsole.log(secondLargest([3, 1, 4]));",
      javascript: "function secondLargest(values) {\n  let largest = -Infinity;\n  let second = null;\n\n  // Track the largest and second largest distinct values.\n\n  return second;\n}\n\nconsole.log(secondLargest([3, 1, 4]));",
      python: "def second_largest(values):\n    largest = float(\"-inf\")\n    second = None\n\n    # Track the largest and second largest distinct values.\n\n    return second\n\nprint(second_largest([3, 1, 4]))",
    },
  },
  "sort-array": {
    id: "sort-array",
    badge: "ARRAYS · DEVELOPING",
    challenge: "Complete sortArray so it returns a new array with the numbers in values sorted smallest to largest. Sort by numeric value, not by spelling — 10 comes after 2. Leave the input list unchanged.",
    example: "sortArray([3, 1, 2]) → [1, 2, 3]\nsortArray([2, 10, 1]) → [1, 2, 10]",
    checks: ["Sort numbers by value, not by spelling.", "Return a new array — do not change the input list."],
    functionName: { typescript: "sortArray", javascript: "sortArray", python: "sort_array" },
    starterCode: {
      typescript: "function sortArray(values: number[]): number[] {\n  const sorted = [...values];\n\n  // Sort sorted smallest to largest, by numeric value.\n\n  return sorted;\n}\n\nconsole.log(sortArray([3, 1, 2]));",
      javascript: "function sortArray(values) {\n  const sorted = [...values];\n\n  // Sort sorted smallest to largest, by numeric value.\n\n  return sorted;\n}\n\nconsole.log(sortArray([3, 1, 2]));",
      python: "def sort_array(values):\n    sorted_values = sorted(values)\n\n    # Sort smallest to largest, by numeric value.\n\n    return sorted_values\n\nprint(sort_array([3, 1, 2]))",
    },
  },
  "store-a-score": {
    id: "store-a-score",
    badge: "VARIABLES · STARTER",
    challenge: "Complete updateScore so it returns the score after adding points to it. Points can be negative when a player loses points.",
    example: "updateScore(10, 5) → 15\nupdateScore(20, -5) → 15",
    checks: ["Keep the current score in a variable, then add the points.", "Negative points lower the score."],
    functionName: { typescript: "updateScore", javascript: "updateScore", python: "update_score" },
    starterCode: {
      typescript: "function updateScore(score: number, points: number): number {\n  let updated = score;\n\n  // Add points to updated.\n\n  return updated;\n}\n\nconsole.log(updateScore(10, 5));",
      javascript: "function updateScore(score, points) {\n  let updated = score;\n\n  // Add points to updated.\n\n  return updated;\n}\n\nconsole.log(updateScore(10, 5));",
      python: "def update_score(score, points):\n    updated = score\n\n    # Add points to updated.\n\n    return updated\n\nprint(update_score(10, 5))",
    },
  },
  "choose-a-route": {
    id: "choose-a-route",
    badge: "CONDITIONALS · STARTER",
    challenge: "Complete routeFor so it returns how to travel a distance in kilometres: \"walk\" for 1 km or less, \"cycle\" for more than 1 km up to 5 km, and \"bus\" for anything longer.",
    example: "routeFor(1) → \"walk\"\nrouteFor(12) → \"bus\"",
    checks: ["Exactly 1 km still counts as walk.", "Exactly 5 km still counts as cycle."],
    functionName: { typescript: "routeFor", javascript: "routeFor", python: "route_for" },
    starterCode: {
      typescript: "function routeFor(distance: number): string {\n  let route = \"walk\";\n\n  // Choose \"walk\", \"cycle\", or \"bus\" from the distance.\n\n  return route;\n}\n\nconsole.log(routeFor(3));",
      javascript: "function routeFor(distance) {\n  let route = \"walk\";\n\n  // Choose \"walk\", \"cycle\", or \"bus\" from the distance.\n\n  return route;\n}\n\nconsole.log(routeFor(3));",
      python: "def route_for(distance):\n    route = \"walk\"\n\n    # Choose \"walk\", \"cycle\", or \"bus\" from the distance.\n\n    return route\n\nprint(route_for(3))",
    },
  },
  "array-basics": {
    id: "array-basics",
    badge: "ARRAYS · STARTER",
    challenge: "Complete firstAndLast so it returns a new list holding the first and last values of values. A one-value list returns that value twice, and an empty list returns an empty list.",
    example: "firstAndLast([1, 2, 3]) → [1, 3]\nfirstAndLast([]) → []",
    checks: ["Pick values by their position: first and last.", "An empty list returns an empty list."],
    functionName: { typescript: "firstAndLast", javascript: "firstAndLast", python: "first_and_last" },
    starterCode: {
      typescript: "function firstAndLast(values: number[]): number[] {\n  const picked: number[] = [];\n\n  // Add the first and last values to picked.\n  // An empty list stays empty.\n\n  return picked;\n}\n\nconsole.log(firstAndLast([1, 2, 3]));",
      javascript: "function firstAndLast(values) {\n  const picked = [];\n\n  // Add the first and last values to picked.\n  // An empty list stays empty.\n\n  return picked;\n}\n\nconsole.log(firstAndLast([1, 2, 3]));",
      python: "def first_and_last(values):\n    picked = []\n\n    # Add the first and last values to picked.\n    # An empty list stays empty.\n\n    return picked\n\nprint(first_and_last([1, 2, 3]))",
    },
  },
  "function-helper": {
    id: "function-helper",
    badge: "FUNCTIONS · DEVELOPING",
    challenge: "Complete greet so it returns a greeting for name: \"Hello, <name>!\". When name is empty, greet a friend instead: \"Hello, friend!\".",
    example: "greet(\"Asha\") → \"Hello, Asha!\"\ngreet(\"\") → \"Hello, friend!\"",
    checks: ["Build the greeting from the name you are given.", "An empty name greets a friend."],
    functionName: { typescript: "greet", javascript: "greet", python: "greet" },
    starterCode: {
      typescript: "function greet(name: string): string {\n  let message = \"\";\n\n  // Build the greeting for name.\n  // An empty name greets a friend.\n\n  return message;\n}\n\nconsole.log(greet(\"Asha\"));",
      javascript: "function greet(name) {\n  let message = \"\";\n\n  // Build the greeting for name.\n  // An empty name greets a friend.\n\n  return message;\n}\n\nconsole.log(greet(\"Asha\"));",
      python: "def greet(name):\n    message = \"\"\n\n    # Build the greeting for name.\n    # An empty name greets a friend.\n\n    return message\n\nprint(greet(\"Asha\"))",
    },
  },
  "array-walk": {
    id: "array-walk",
    badge: "ARRAYS · DEVELOPING",
    challenge: "Complete countAbove so it returns how many numbers in values are strictly greater than limit. A value equal to limit does not count, and an empty list counts as 0.",
    example: "countAbove([1, 5, 3, 8], 4) → 2\ncountAbove([], 0) → 0",
    checks: ["Walk every value and count only those above limit.", "A value equal to limit does not count."],
    functionName: { typescript: "countAbove", javascript: "countAbove", python: "count_above" },
    starterCode: {
      typescript: "function countAbove(values: number[], limit: number): number {\n  let count = 0;\n\n  // Count each value that is greater than limit.\n\n  return count;\n}\n\nconsole.log(countAbove([1, 5, 3, 8], 4));",
      javascript: "function countAbove(values, limit) {\n  let count = 0;\n\n  // Count each value that is greater than limit.\n\n  return count;\n}\n\nconsole.log(countAbove([1, 5, 3, 8], 4));",
      python: "def count_above(values, limit):\n    count = 0\n\n    # Count each value that is greater than limit.\n\n    return count\n\nprint(count_above([1, 5, 3, 8], 4))",
    },
  },
};
