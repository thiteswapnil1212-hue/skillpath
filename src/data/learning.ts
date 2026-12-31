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
  { id: "swap-pair", title: "Swap the pair", description: "Exchange two values using a temporary variable.", conceptId: "variables", estimatedMinutes: 8, difficulty: "starter" },
  { id: "celsius-to-fahrenheit", title: "Convert the temperature", description: "Turn a Celsius temperature into Fahrenheit with a formula.", conceptId: "variables", estimatedMinutes: 9, difficulty: "starter" },
  { id: "rectangle-area", title: "Area of a rectangle", description: "Multiply width and height, guarding against impossible sizes.", conceptId: "variables", estimatedMinutes: 10, difficulty: "developing" },
  { id: "grade-band", title: "Which grade band", description: "Turn marks into a grade letter with ordered conditions.", conceptId: "conditionals", estimatedMinutes: 12, difficulty: "developing" },
  { id: "leap-year", title: "Leap year or not", description: "Apply the full leap-year rule with combined conditions.", conceptId: "conditionals", estimatedMinutes: 14, difficulty: "developing" },
  { id: "sum-to-n", title: "Add up to n", description: "Accumulate every whole number from 1 to n in a loop.", conceptId: "loops", estimatedMinutes: 12, difficulty: "starter" },
  { id: "count-digits", title: "Count the digits", description: "Peel digits off a number one at a time with division.", conceptId: "loops", estimatedMinutes: 14, difficulty: "developing" },
  { id: "count-occurrences", title: "How many times", description: "Count how often a target value appears in a list.", conceptId: "arrays", estimatedMinutes: 12, difficulty: "developing" },
  { id: "average-value", title: "Find the average", description: "Add a list up, then share the total evenly.", conceptId: "arrays", estimatedMinutes: 13, difficulty: "developing" },
  { id: "unique-values", title: "Keep each once", description: "Build a new list with duplicates removed, order kept.", conceptId: "arrays", estimatedMinutes: 16, difficulty: "stretch" },
  { id: "is-even", title: "Even or odd", description: "A small helper that answers one yes/no question.", conceptId: "functions", estimatedMinutes: 8, difficulty: "starter" },
  { id: "max-of-three", title: "Biggest of three", description: "Compare three values and return the largest.", conceptId: "functions", estimatedMinutes: 11, difficulty: "developing" },
  { id: "repeat-string", title: "Repeat the text", description: "Build a string by joining copies of the same text.", conceptId: "functions", estimatedMinutes: 12, difficulty: "developing" },
  { id: "filter-positive", title: "Keep the positives", description: "Filter a list down to only the values above zero.", conceptId: "array-iteration", estimatedMinutes: 13, difficulty: "developing" },
  { id: "running-total", title: "Running total", description: "Turn a list into the totals so far at each step.", conceptId: "array-iteration", estimatedMinutes: 15, difficulty: "stretch" },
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
      python: "def sort_array(values):\n    sorted_values = list(values)\n\n    # Sort sorted_values smallest to largest, by numeric value.\n\n    return sorted_values\n\nprint(sort_array([3, 1, 2]))",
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
  "swap-pair": {
    id: "swap-pair",
    badge: "VARIABLES \u00b7 STARTER",
    challenge: "Complete swapPair so it returns a list with the two values exchanged: [b, a]. The values can be any numbers, including negatives and zero.",
    example: "swapPair(3, 7) \u2192 [7, 3]\nswapPair(5, 5) \u2192 [5, 5]",
    checks: ["Keep one value safe in a temporary variable before overwriting.", "Equal values still return a two-value list."],
    functionName: { typescript: "swapPair", javascript: "swapPair", python: "swap_pair" },
    starterCode: {
      typescript: "function swapPair(a: number, b: number): number[] {\n  let temp = a;\n\n  // Exchange a and b using temp, then return [a, b].\n\n  return [a, b];\n}\n\nconsole.log(swapPair(3, 7));",
      javascript: "function swapPair(a, b) {\n  let temp = a;\n\n  // Exchange a and b using temp, then return [a, b].\n\n  return [a, b];\n}\n\nconsole.log(swapPair(3, 7));",
      python: "def swap_pair(a, b):\n    temp = a\n\n    # Exchange a and b using temp, then return [a, b].\n\n    return [a, b]\n\nprint(swap_pair(3, 7))",
    },
  },
  "celsius-to-fahrenheit": {
    id: "celsius-to-fahrenheit",
    badge: "VARIABLES \u00b7 STARTER",
    challenge: "Complete celsiusToFahrenheit so it returns the Fahrenheit temperature for a Celsius input: multiply by 9, divide by 5, then add 32.",
    example: "celsiusToFahrenheit(0) \u2192 32\ncelsiusToFahrenheit(100) \u2192 212",
    checks: ["Use the formula in order: \u00d7 9, \u00f7 5, + 32.", "Negative Celsius values work the same way."],
    functionName: { typescript: "celsiusToFahrenheit", javascript: "celsiusToFahrenheit", python: "celsius_to_fahrenheit" },
    starterCode: {
      typescript: "function celsiusToFahrenheit(celsius: number): number {\n  let fahrenheit = celsius;\n\n  // Convert: multiply by 9, divide by 5, add 32.\n\n  return fahrenheit;\n}\n\nconsole.log(celsiusToFahrenheit(0));",
      javascript: "function celsiusToFahrenheit(celsius) {\n  let fahrenheit = celsius;\n\n  // Convert: multiply by 9, divide by 5, add 32.\n\n  return fahrenheit;\n}\n\nconsole.log(celsiusToFahrenheit(0));",
      python: "def celsius_to_fahrenheit(celsius):\n    fahrenheit = celsius\n\n    # Convert: multiply by 9, divide by 5, add 32.\n\n    return fahrenheit\n\nprint(celsius_to_fahrenheit(0))",
    },
  },
  "rectangle-area": {
    id: "rectangle-area",
    badge: "VARIABLES \u00b7 DEVELOPING",
    challenge: "Complete rectangleArea so it returns width \u00d7 height. If either side is zero or negative, the rectangle cannot exist \u2014 return 0.",
    example: "rectangleArea(4, 5) \u2192 20\nrectangleArea(0, 5) \u2192 0",
    checks: ["Area is width times height.", "A zero or negative side returns 0."],
    functionName: { typescript: "rectangleArea", javascript: "rectangleArea", python: "rectangle_area" },
    starterCode: {
      typescript: "function rectangleArea(width: number, height: number): number {\n  let area = 0;\n\n  // If both sides are positive, area is width times height.\n\n  return area;\n}\n\nconsole.log(rectangleArea(4, 5));",
      javascript: "function rectangleArea(width, height) {\n  let area = 0;\n\n  // If both sides are positive, area is width times height.\n\n  return area;\n}\n\nconsole.log(rectangleArea(4, 5));",
      python: "def rectangle_area(width, height):\n    area = 0\n\n    # If both sides are positive, area is width times height.\n\n    return area\n\nprint(rectangle_area(4, 5))",
    },
  },
  "grade-band": {
    id: "grade-band",
    badge: "CONDITIONALS \u00b7 DEVELOPING",
    challenge: "Complete gradeFor so it returns a grade letter for marks: \"A\" for 90 or more, \"B\" for 75 or more, \"C\" for 60 or more, \"D\" for 40 or more, and \"F\" below 40.",
    example: "gradeFor(95) \u2192 \"A\"\ngradeFor(40) \u2192 \"D\"",
    checks: ["Check the highest band first.", "Exactly 90 is an A; exactly 40 is a D."],
    functionName: { typescript: "gradeFor", javascript: "gradeFor", python: "grade_for" },
    starterCode: {
      typescript: "function gradeFor(marks: number): string {\n  let grade = \"F\";\n\n  // Choose the band: A from 90, B from 75, C from 60, D from 40.\n\n  return grade;\n}\n\nconsole.log(gradeFor(95));",
      javascript: "function gradeFor(marks) {\n  let grade = \"F\";\n\n  // Choose the band: A from 90, B from 75, C from 60, D from 40.\n\n  return grade;\n}\n\nconsole.log(gradeFor(95));",
      python: "def grade_for(marks):\n    grade = \"F\"\n\n    # Choose the band: A from 90, B from 75, C from 60, D from 40.\n\n    return grade\n\nprint(grade_for(95))",
    },
  },
  "leap-year": {
    id: "leap-year",
    badge: "CONDITIONALS \u00b7 DEVELOPING",
    challenge: "Complete isLeapYear so it returns true for leap years. A year is a leap year when it is divisible by 4, except century years, which must be divisible by 400. So 2000 was a leap year but 1900 was not.",
    example: "isLeapYear(2024) \u2192 true\nisLeapYear(1900) \u2192 false",
    checks: ["Divisible by 400 always counts.", "Divisible by 100 but not 400 never counts; otherwise check divisible by 4."],
    functionName: { typescript: "isLeapYear", javascript: "isLeapYear", python: "is_leap_year" },
    starterCode: {
      typescript: "function isLeapYear(year: number): boolean {\n  let leap = false;\n\n  // Leap: divisible by 400, or divisible by 4 but not by 100.\n\n  return leap;\n}\n\nconsole.log(isLeapYear(2024));",
      javascript: "function isLeapYear(year) {\n  let leap = false;\n\n  // Leap: divisible by 400, or divisible by 4 but not by 100.\n\n  return leap;\n}\n\nconsole.log(isLeapYear(2024));",
      python: "def is_leap_year(year):\n    leap = False\n\n    # Leap: divisible by 400, or divisible by 4 but not by 100.\n\n    return leap\n\nprint(is_leap_year(2024))",
    },
  },
  "sum-to-n": {
    id: "sum-to-n",
    badge: "LOOPS \u00b7 STARTER",
    challenge: "Complete sumTo so it returns the sum of every whole number from 1 up to n. For n below 1, return 0.",
    example: "sumTo(4) \u2192 10\nsumTo(0) \u2192 0",
    checks: ["Start the total at 0 and add each number from 1 to n.", "n below 1 returns 0."],
    functionName: { typescript: "sumTo", javascript: "sumTo", python: "sum_to" },
    starterCode: {
      typescript: "function sumTo(n: number): number {\n  let total = 0;\n\n  // Add each number from 1 up to n into total.\n\n  return total;\n}\n\nconsole.log(sumTo(4));",
      javascript: "function sumTo(n) {\n  let total = 0;\n\n  // Add each number from 1 up to n into total.\n\n  return total;\n}\n\nconsole.log(sumTo(4));",
      python: "def sum_to(n):\n    total = 0\n\n    # Add each number from 1 up to n into total.\n\n    return total\n\nprint(sum_to(4))",
    },
  },
  "count-digits": {
    id: "count-digits",
    badge: "LOOPS \u00b7 DEVELOPING",
    challenge: "Complete countDigits so it returns how many digits a whole number has. Zero has 1 digit, and negative numbers count the same as positive ones: -907 has 3 digits.",
    example: "countDigits(907) \u2192 3\ncountDigits(0) \u2192 1",
    checks: ["Repeatedly divide by 10 and count the steps.", "Zero and negatives: 0 \u2192 1, -907 \u2192 3."],
    functionName: { typescript: "countDigits", javascript: "countDigits", python: "count_digits" },
    starterCode: {
      typescript: "function countDigits(n: number): number {\n  let count = 0;\n  let value = Math.abs(n);\n\n  // Count digits by dividing value by 10 until nothing is left.\n  // Zero still has 1 digit.\n\n  return count;\n}\n\nconsole.log(countDigits(907));",
      javascript: "function countDigits(n) {\n  let count = 0;\n  let value = Math.abs(n);\n\n  // Count digits by dividing value by 10 until nothing is left.\n  // Zero still has 1 digit.\n\n  return count;\n}\n\nconsole.log(countDigits(907));",
      python: "def count_digits(n):\n    count = 0\n    value = abs(n)\n\n    # Count digits by dividing value by 10 until nothing is left.\n    # Zero still has 1 digit.\n\n    return count\n\nprint(count_digits(907))",
    },
  },
  "count-occurrences": {
    id: "count-occurrences",
    badge: "ARRAYS \u00b7 DEVELOPING",
    challenge: "Complete countOccurrences so it returns how many times target appears in values. An empty list, or a target that never appears, returns 0.",
    example: "countOccurrences([2, 5, 2, 2], 2) \u2192 3\ncountOccurrences([], 2) \u2192 0",
    checks: ["Visit every value and compare it with target.", "A target that never appears returns 0."],
    functionName: { typescript: "countOccurrences", javascript: "countOccurrences", python: "count_occurrences" },
    starterCode: {
      typescript: "function countOccurrences(values: number[], target: number): number {\n  let count = 0;\n\n  // Count each value that equals target.\n\n  return count;\n}\n\nconsole.log(countOccurrences([2, 5, 2, 2], 2));",
      javascript: "function countOccurrences(values, target) {\n  let count = 0;\n\n  // Count each value that equals target.\n\n  return count;\n}\n\nconsole.log(countOccurrences([2, 5, 2, 2], 2));",
      python: "def count_occurrences(values, target):\n    count = 0\n\n    # Count each value that equals target.\n\n    return count\n\nprint(count_occurrences([2, 5, 2, 2], 2))",
    },
  },
  "average-value": {
    id: "average-value",
    badge: "ARRAYS \u00b7 DEVELOPING",
    challenge: "Complete average so it returns the mean of the numbers in values: the total divided by how many values there are. An empty list returns 0.",
    example: "average([2, 4, 6]) \u2192 4\naverage([]) \u2192 0",
    checks: ["Average is total divided by count.", "An empty list returns 0 instead of dividing by zero."],
    functionName: { typescript: "average", javascript: "average", python: "average" },
    starterCode: {
      typescript: "function average(values: number[]): number {\n  let total = 0;\n\n  // Add every value into total, then divide by how many there are.\n  // An empty list returns 0.\n\n  return total;\n}\n\nconsole.log(average([2, 4, 6]));",
      javascript: "function average(values) {\n  let total = 0;\n\n  // Add every value into total, then divide by how many there are.\n  // An empty list returns 0.\n\n  return total;\n}\n\nconsole.log(average([2, 4, 6]));",
      python: "def average(values):\n    total = 0\n\n    # Add every value into total, then divide by how many there are.\n    # An empty list returns 0.\n\n    return total\n\nprint(average([2, 4, 6]))",
    },
  },
  "unique-values": {
    id: "unique-values",
    badge: "ARRAYS \u00b7 STRETCH",
    challenge: "Complete uniqueValues so it returns a new list holding each value of values once, in the order it first appears. An empty list returns an empty list.",
    example: "uniqueValues([3, 1, 3, 2, 1]) \u2192 [3, 1, 2]\nuniqueValues([]) \u2192 []",
    checks: ["Keep a value only the first time you see it.", "The order is first-appearance order, not sorted order."],
    functionName: { typescript: "uniqueValues", javascript: "uniqueValues", python: "unique_values" },
    starterCode: {
      typescript: "function uniqueValues(values: number[]): number[] {\n  const result: number[] = [];\n\n  // Add each value to result only if it is not already there.\n\n  return result;\n}\n\nconsole.log(uniqueValues([3, 1, 3, 2, 1]));",
      javascript: "function uniqueValues(values) {\n  const result = [];\n\n  // Add each value to result only if it is not already there.\n\n  return result;\n}\n\nconsole.log(uniqueValues([3, 1, 3, 2, 1]));",
      python: "def unique_values(values):\n    result = []\n\n    # Add each value to result only if it is not already there.\n\n    return result\n\nprint(unique_values([3, 1, 3, 2, 1]))",
    },
  },
  "is-even": {
    id: "is-even",
    badge: "FUNCTIONS \u00b7 STARTER",
    challenge: "Complete isEven so it returns true when n is even and false when n is odd. Zero is even, and negative even numbers count too.",
    example: "isEven(4) \u2192 true\nisEven(7) \u2192 false",
    checks: ["Even means divisible by 2 with no remainder.", "Zero is even."],
    functionName: { typescript: "isEven", javascript: "isEven", python: "is_even" },
    starterCode: {
      typescript: "function isEven(n: number): boolean {\n  let even = false;\n\n  // n is even when dividing by 2 leaves no remainder.\n\n  return even;\n}\n\nconsole.log(isEven(4));",
      javascript: "function isEven(n) {\n  let even = false;\n\n  // n is even when dividing by 2 leaves no remainder.\n\n  return even;\n}\n\nconsole.log(isEven(4));",
      python: "def is_even(n):\n    even = False\n\n    # n is even when dividing by 2 leaves no remainder.\n\n    return even\n\nprint(is_even(4))",
    },
  },
  "max-of-three": {
    id: "max-of-three",
    badge: "FUNCTIONS \u00b7 DEVELOPING",
    challenge: "Complete maxOfThree so it returns the largest of the three numbers a, b, and c. When values tie, return that shared largest value.",
    example: "maxOfThree(3, 9, 5) \u2192 9\nmaxOfThree(7, 7, 2) \u2192 7",
    checks: ["Start by assuming a is the biggest, then challenge it.", "Ties return the shared value."],
    functionName: { typescript: "maxOfThree", javascript: "maxOfThree", python: "max_of_three" },
    starterCode: {
      typescript: "function maxOfThree(a: number, b: number, c: number): number {\n  let biggest = a;\n\n  // Challenge biggest with b, then with c.\n\n  return biggest;\n}\n\nconsole.log(maxOfThree(3, 9, 5));",
      javascript: "function maxOfThree(a, b, c) {\n  let biggest = a;\n\n  // Challenge biggest with b, then with c.\n\n  return biggest;\n}\n\nconsole.log(maxOfThree(3, 9, 5));",
      python: "def max_of_three(a, b, c):\n    biggest = a\n\n    # Challenge biggest with b, then with c.\n\n    return biggest\n\nprint(max_of_three(3, 9, 5))",
    },
  },
  "repeat-string": {
    id: "repeat-string",
    badge: "FUNCTIONS \u00b7 DEVELOPING",
    challenge: "Complete repeatText so it returns text repeated times times, joined with nothing between copies. When times is 0 or negative, return an empty string.",
    example: "repeatText(\"ab\", 3) \u2192 \"ababab\"\nrepeatText(\"ab\", 0) \u2192 \"\"",
    checks: ["Start with an empty result and add one copy per round.", "Zero or negative times returns an empty string."],
    functionName: { typescript: "repeatText", javascript: "repeatText", python: "repeat_text" },
    starterCode: {
      typescript: "function repeatText(text: string, times: number): string {\n  let result = \"\";\n\n  // Add text to result, times times.\n\n  return result;\n}\n\nconsole.log(repeatText(\"ab\", 3));",
      javascript: "function repeatText(text, times) {\n  let result = \"\";\n\n  // Add text to result, times times.\n\n  return result;\n}\n\nconsole.log(repeatText(\"ab\", 3));",
      python: "def repeat_text(text, times):\n    result = \"\"\n\n    # Add text to result, times times.\n\n    return result\n\nprint(repeat_text(\"ab\", 3))",
    },
  },
  "filter-positive": {
    id: "filter-positive",
    badge: "ARRAYS \u00b7 DEVELOPING",
    challenge: "Complete positives so it returns a new list holding only the numbers in values that are greater than 0, in their original order. Zero does not count as positive.",
    example: "positives([3, -1, 0, 5]) \u2192 [3, 5]\npositives([]) \u2192 []",
    checks: ["Keep a value only when it is greater than 0.", "Order stays as it was in the input."],
    functionName: { typescript: "positives", javascript: "positives", python: "positives" },
    starterCode: {
      typescript: "function positives(values: number[]): number[] {\n  const result: number[] = [];\n\n  // Add each value greater than 0 to result.\n\n  return result;\n}\n\nconsole.log(positives([3, -1, 0, 5]));",
      javascript: "function positives(values) {\n  const result = [];\n\n  // Add each value greater than 0 to result.\n\n  return result;\n}\n\nconsole.log(positives([3, -1, 0, 5]));",
      python: "def positives(values):\n    result = []\n\n    # Add each value greater than 0 to result.\n\n    return result\n\nprint(positives([3, -1, 0, 5]))",
    },
  },
  "running-total": {
    id: "running-total",
    badge: "ARRAYS \u00b7 STRETCH",
    challenge: "Complete runningTotal so it returns a list where each entry is the sum of all values up to that position. An empty list returns an empty list.",
    example: "runningTotal([1, 2, 3]) \u2192 [1, 3, 6]\nrunningTotal([]) \u2192 []",
    checks: ["Keep a running sum and record it after each value.", "The result has the same length as the input."],
    functionName: { typescript: "runningTotal", javascript: "runningTotal", python: "running_total" },
    starterCode: {
      typescript: "function runningTotal(values: number[]): number[] {\n  const result: number[] = [];\n  let total = 0;\n\n  // Add each value to total, then record total in result.\n\n  return result;\n}\n\nconsole.log(runningTotal([1, 2, 3]));",
      javascript: "function runningTotal(values) {\n  const result = [];\n  let total = 0;\n\n  // Add each value to total, then record total in result.\n\n  return result;\n}\n\nconsole.log(runningTotal([1, 2, 3]));",
      python: "def running_total(values):\n    result = []\n    total = 0\n\n    # Add each value to total, then record total in result.\n\n    return result\n\nprint(running_total([1, 2, 3]))",
    },
  },
};
