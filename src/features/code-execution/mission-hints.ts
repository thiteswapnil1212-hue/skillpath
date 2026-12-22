/**
 * Mission-authored hint ladder for the arena.
 *
 * Three levels per mission, revealed one at a time:
 *   1. a small nudge — which idea to think about;
 *   2. a bigger hint — the approach in plain words, no solution code;
 *   3. a worked mini-example on a DIFFERENT small input or a sibling
 *      problem — never a hidden test case and never the full solution.
 *
 * This is separate from the notes-grounded mentor: these hints are
 * written for each mission, the mentor searches lesson notes. The UI
 * labels the two clearly so learners know which is which.
 */
export interface MissionHintLadder {
  /** Level 1 — small nudge toward the right idea. */
  nudge: string;
  /** Level 2 — the approach in plain words, without solution code. */
  approach: string;
  /** Level 3 — worked mini-example on a different input/problem. */
  workedExample: string;
}

export const MISSION_HINTS: Record<string, MissionHintLadder> = {
  "store-a-score": {
    nudge: "Think variables: the score you are given is the starting value, and points is the change to apply to it.",
    approach: "Take the current score, add points to it (points may be negative, which simply lowers the total), and return that new value. No loop or condition is needed — one update is the whole job.",
    workedExample: "Same idea with money: a wallet holds 40 rupees and you spend 15, so the change is -15 and the new amount is 40 + (-15) = 25.",
  },
  "choose-a-route": {
    nudge: "Think conditionals with boundaries: there are three distance bands, and the exact edges (1 km and 5 km) belong to the shorter option.",
    approach: "Check the smallest band first: if the distance is 1 or less, walk. Otherwise, if it is 5 or less, cycle. Anything left over is a bus ride. Ordering the checks this way means each condition only has to test its upper edge.",
    workedExample: "Same shape with shoe sizes: up to size 5 is \"small\", up to size 8 is \"medium\", anything bigger is \"large\" — size 5 itself is still \"small\", just like exactly 1 km is still a walk.",
  },
  "loop-count": {
    nudge: "Think loops with a counter: you collect numbers while the counter is still at least 1, and the counter must move toward stopping every round.",
    approach: "Start an empty list and a counter at the input value. While the counter is greater than 0, add the counter to the list, then subtract 1 from it. When the counter reaches 0 the loop ends and you return the list.",
    workedExample: "Counting seats from 2 down: start with an empty list, add 2, counter becomes 1, add 1, counter becomes 0, stop — the list is [2, 1]. The same steps with a bigger start just run more rounds.",
  },
  "array-basics": {
    nudge: "Think positions in a list: the first value sits at index 0, and the last value sits at the length minus one.",
    approach: "If the list is empty, return an empty list. Otherwise build a new list holding the value at index 0 and the value at the final index. A one-value list naturally gives that value twice, because its first and last positions are the same slot.",
    workedExample: "For a queue of names [\"Ana\", \"Ben\", \"Cid\", \"Dee\"], the first name is at index 0 (\"Ana\") and the last is at index 3 (\"Dee\"), so the picked pair is [\"Ana\", \"Dee\"] — the middle names are skipped.",
  },
  "function-helper": {
    nudge: "Think functions plus one condition: the greeting is built from the name, except when there is no name at all.",
    approach: "If the name is an empty string, use \"friend\" in its place. Then join the pieces \"Hello, \", the chosen name, and \"!\" into one string and return it. The function should return the greeting, not print it.",
    workedExample: "Building a label the same way: a parcel for \"Ravi\" becomes \"Parcel for Ravi\", and a parcel with no name becomes \"Parcel for guest\" — swap in the fallback word first, then join the pieces.",
  },
  "array-walk": {
    nudge: "Think array iteration with a counter: visit every value, and only some of them earn a point.",
    approach: "Start a count at 0. Walk through each value in the list; whenever a value is strictly greater than the limit, add 1 to the count. A value equal to the limit earns nothing. Return the count after the walk.",
    workedExample: "Counting tall plants: heights [10, 25, 30] with a limit of 25 — 10 is not above, 25 is equal so it does not count, 30 is above — the count is 1.",
  },
  "array-sum": {
    nudge: "Think accumulator: one variable holds the running total, and it must start before the loop so every value can be added into it.",
    approach: "Start the total at 0. For each value in the list, add that value into the total. Negative values and zeros are added just like the rest. After the loop, return the total — an empty list never enters the loop, so it returns 0.",
    workedExample: "Adding a small bill: prices [4, 9, 2] — total starts 0, becomes 4, then 13, then 15. Each step adds one price to what is already there.",
  },
  "reverse-string": {
    nudge: "Think building a string one character at a time: you can visit the characters from the end, or put each new character at the front.",
    approach: "Start with an empty result string. Walk the text from its last character to its first, appending each character to the result. Return the result — empty text never enters the loop, so it returns an empty string.",
    workedExample: "Reversing \"cat\": visit t first, then a, then c, building \"t\", then \"ta\", then \"tac\". The last letter of the original becomes the first letter of the result.",
  },
  "max-element": {
    nudge: "Think keeping the best so far: one variable remembers the largest value seen, and each new value challenges it.",
    approach: "Start by assuming the first value is the largest. Then compare every remaining value against it; whenever a value is bigger, it becomes the new largest. Return the largest at the end. Starting from the first value (not 0) is what makes all-negative lists work.",
    workedExample: "Finding the tallest in [150, 172, 165]: start with 150, 172 is bigger so it takes over, 165 is not bigger than 172 so nothing changes — the answer is 172.",
  },
  "palindrome-check": {
    nudge: "Think two steps: first clean the text down to letters and digits, then compare it with its reverse.",
    approach: "Build a cleaned string keeping only letters and digits, lowercased, dropping spaces and punctuation. Then build the reverse of the cleaned string the way the reverse mission does. The text is a palindrome exactly when cleaned and its reverse are equal — empty cleaned text equals its reverse, so it counts.",
    workedExample: "Cleaning \"No lemon, no melon\" gives \"nolemonnomelon\", which reads the same backwards — so it is a palindrome even though the original has spaces and a comma.",
  },
  "fizzbuzz": {
    nudge: "Think conditionals inside a loop, and check the combined case before the single ones.",
    approach: "Loop from 1 up to n. For each number, first test whether it is divisible by both 3 and 5 — that gives \"FizzBuzz\". Then test divisible by 3 alone, then by 5 alone. Otherwise add the number itself as a string. Every entry in the list is a string, and n below 1 means the loop never runs, giving an empty list.",
    workedExample: "For the number 6: divisible by 3 but not by 5, so it becomes \"Fizz\". For 10: divisible by 5 but not by 3, so \"Buzz\". For 7: neither, so it stays \"7\" — digits in quotes, because the list holds strings.",
  },
  "factorial": {
    nudge: "Think accumulator again, but multiplying: the running result starts at 1, not 0, because multiplying by 0 would wipe everything out.",
    approach: "If the input is negative, return -1 straight away. Otherwise start the result at 1 and multiply it by every whole number from 2 up to n. For n = 0 or 1 the loop never runs and the starting 1 is the answer, which matches 0! = 1.",
    workedExample: "Working out 4! by hand: start at 1, multiply by 2 gives 2, by 3 gives 6, by 4 gives 24. Each step multiplies the running result by the next number.",
  },
  "count-vowels": {
    nudge: "Think walking a string with a counter: each character either is a vowel and earns a point, or it is not.",
    approach: "Start a count at 0. Look at every character in the text; if its lowercase form is one of a, e, i, o, u, add 1 to the count. The letter y never counts, and empty text returns 0.",
    workedExample: "Counting vowels in \"banana\": b no, a yes (1), n no, a yes (2), n no, a yes (3) — the count is 3. Uppercase vowels count too, so check the lowercase form of each character.",
  },
  "second-largest": {
    nudge: "Think tracking two champions: the largest value, and the best value that is strictly smaller than it.",
    approach: "Walk the list keeping the largest value and the second largest distinct value. A value bigger than the largest pushes the old largest down into second place. A value between second and largest becomes the new second. Duplicates of the largest change nothing. If no second distinct value was ever found, return null (None in Python).",
    workedExample: "For scores [70, 90, 90, 85]: largest ends at 90, and the second 90 is a duplicate so it does not count — the second largest distinct score is 85.",
  },
  "sort-array": {
    nudge: "Think copying before sorting: the mission wants a new list, and numbers must be compared by value, not by spelling.",
    approach: "Make a copy of the list first so the caller's list stays unchanged, then sort the copy with a numeric comparison (smaller minus larger) rather than the default text ordering — that is what puts 2 before 10. Return the sorted copy.",
    workedExample: "Sorting [30, 4, 100] by spelling would give [100, 30, 4], because \"1\" comes before \"3\" and \"4\" as text. Sorting by numeric value gives [4, 30, 100], which is the order the mission wants.",
  },
  "swap-pair": {
    nudge: "Think variables: if you overwrite a first, its old value is gone \u2014 park it somewhere safe.",
    approach: "Save a in a temporary variable, copy b into a, then copy the saved value into b. Return the pair as a list in the new order.",
    workedExample: "Swapping two cups with a third empty cup: pour cup A into the spare, pour cup B into A, then pour the spare into B \u2014 nothing is lost.",
  },
  "celsius-to-fahrenheit": {
    nudge: "Think formula steps: one variable holds the temperature while you transform it step by step.",
    approach: "Start from the Celsius value, multiply it by 9, divide the result by 5, then add 32. Each step updates the same variable before you return it.",
    workedExample: "Converting 10 by hand: 10 \u00d7 9 = 90, 90 \u00f7 5 = 18, 18 + 32 = 50 \u2014 so the answer is 50.",
  },
  "rectangle-area": {
    nudge: "Think variables plus a guard: check the sizes make sense before you multiply.",
    approach: "If width and height are both greater than 0, multiply them and return the product. Otherwise return 0 \u2014 the starter already holds 0 for that case.",
    workedExample: "A notebook cover 6 by 8: both sides positive, so the area is 6 \u00d7 8 = 48. A side of -1 is impossible, so that case returns 0.",
  },
  "grade-band": {
    nudge: "Think conditionals with bands: test from the top band down so each check only needs its lower edge.",
    approach: "If marks is 90 or more, the grade is A. Otherwise if 75 or more, B; then 60 for C, then 40 for D. Anything left is F, which the starter already holds.",
    workedExample: "Same shape with water levels: 90+ is \"full\", 60+ is \"half\", below that \"low\" \u2014 a level of exactly 90 counts as full, just like 90 marks is an A.",
  },
  "leap-year": {
    nudge: "Think combined conditions: there is one always-yes case, one always-no case, and the normal divisible-by-4 case.",
    approach: "Return true when the year is divisible by 400, or when it is divisible by 4 and not divisible by 100. The remainder operator tells you divisibility: year % 4 === 0 means divisible by 4.",
    workedExample: "Checking 2400 by hand: 2400 \u00f7 400 is exact, so it is a leap year. Checking 2200: divisible by 100 but not 400, so it is not \u2014 even though 2200 \u00f7 4 is exact.",
  },
  "sum-to-n": {
    nudge: "Think accumulator with a counter: the loop variable itself is the value you add each round.",
    approach: "Start total at 0. Count from 1 up to n, adding the counter into total each round. When n is below 1 the loop never runs, so total stays 0.",
    workedExample: "Adding up to 3 by hand: total 0, add 1 \u2192 1, add 2 \u2192 3, add 3 \u2192 6.",
  },
  "count-digits": {
    nudge: "Think loops with shrinking value: each division by 10 removes exactly one digit.",
    approach: "Work with the absolute value. While it is greater than 0, divide it by 10 (dropping the fraction) and add 1 to the count. If the number was 0, the loop never runs, so handle that as 1 digit.",
    workedExample: "Counting digits of 45 by hand: 45 \u2192 divide \u2192 4 (count 1), 4 \u2192 divide \u2192 0 (count 2), stop \u2014 2 digits.",
  },
  "count-occurrences": {
    nudge: "Think arrays with a counter: only exact matches earn a point.",
    approach: "Start count at 0, walk the list, and add 1 whenever a value equals target. Return the count \u2014 it stays 0 when nothing matches.",
    workedExample: "Counting red pens in [red, blue, red]: first matches (1), second does not, third matches (2) \u2014 the count is 2.",
  },
  "average-value": {
    nudge: "Think two steps: first the total, then share it by the count.",
    approach: "Add every value into total. If the list is empty, return 0. Otherwise return total divided by the length of the list.",
    workedExample: "Averaging [4, 8] by hand: total is 12, there are 2 values, 12 \u00f7 2 = 6.",
  },
  "unique-values": {
    nudge: "Think building a list with a membership check: have I already kept this value?",
    approach: "Walk the list. For each value, check whether result already contains it; if not, append it. Duplicates are skipped, so first-appearance order is preserved.",
    workedExample: "Tidying [8, 8, 6] by hand: 8 is new, keep it; the next 8 is already kept, skip; 6 is new, keep \u2014 the result is [8, 6].",
  },
  "is-even": {
    nudge: "Think functions returning a decision: the remainder after dividing by 2 tells you everything.",
    approach: "Compute n % 2. When the remainder is 0 the number is even, so return true; otherwise return false.",
    workedExample: "Checking 10 by hand: 10 % 2 is 0, so 10 is even. Checking 9: 9 % 2 is 1, so 9 is odd.",
  },
  "max-of-three": {
    nudge: "Think champion and challengers: keep the biggest so far and let each next value try to beat it.",
    approach: "Start with biggest = a. If b is bigger, biggest becomes b. Then if c is bigger than the current biggest, biggest becomes c. Return biggest.",
    workedExample: "Biggest of 4, 6, 5 by hand: champion 4, challenger 6 wins, challenger 5 loses to 6 \u2014 the answer is 6.",
  },
  "repeat-string": {
    nudge: "Think functions plus a loop: one copy per round, building the result string.",
    approach: "Start with an empty string. Loop times times, each round adding text onto the end of result. When times is 0 or negative the loop never runs and the empty string is returned.",
    workedExample: "Repeating \"ha\" twice by hand: result starts empty, add \"ha\" \u2192 \"ha\", add \"ha\" again \u2192 \"haha\".",
  },
  "filter-positive": {
    nudge: "Think array iteration with a filter: visit everything, keep only what passes the test.",
    approach: "Walk the list and append a value to result only when it is greater than 0. Zero and negatives are skipped, and the kept values stay in order.",
    workedExample: "Filtering [2, -3, 6] by hand: 2 passes, -3 fails, 6 passes \u2014 the result is [2, 6].",
  },
  "running-total": {
    nudge: "Think accumulator plus recording: after each addition, snapshot the total into the result.",
    approach: "Start total at 0. For each value, add it to total, then append the new total to result. The result grows by one entry per input value.",
    workedExample: "Running total of [4, 1, 5] by hand: total 4, record 4; total 5, record 5; total 10, record 10 \u2014 the result is [4, 5, 10].",
  },
};

export type HintLevel = 1 | 2 | 3;

export const HINT_LEVEL_LABELS: Record<HintLevel, string> = {
  1: "Level 1 · Small nudge",
  2: "Level 2 · Bigger hint",
  3: "Level 3 · Worked example",
};

/** Returns the authored ladder for a mission, or null when none exists. */
export function getMissionHints(missionId: string): MissionHintLadder | null {
  return MISSION_HINTS[missionId] ?? null;
}

/** The hint text for one level of a ladder. */
export function hintTextForLevel(ladder: MissionHintLadder, level: HintLevel): string {
  if (level === 1) return ladder.nudge;
  if (level === 2) return ladder.approach;
  return ladder.workedExample;
}
