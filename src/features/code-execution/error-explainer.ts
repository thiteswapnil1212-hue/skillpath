/**
 * Plain-language error explainer for local arena runs.
 *
 * Deterministic, local mapping from the raw error text a Python or
 * JavaScript run produced to a beginner-friendly explanation: what it
 * means, the likely cause, and what to check. No external API is
 * called and student code never leaves the browser. The raw error is
 * always shown as-is by the UI; this only adds an explanation under
 * it. Errors with no known pattern return null so the UI can say
 * honestly that there is no simple explanation yet.
 */
export type ExplainableLanguage = "python" | "javascript" | "typescript";

export interface ErrorExplanation {
  /** The error kind that was recognised, e.g. "NameError". */
  kind: string;
  /** Line number from the raw error, when it carries one. */
  line: number | null;
  /** What the error means, in plain words. */
  meaning: string;
  /** The most likely cause in beginner code. */
  likelyCause: string;
  /** Concrete things to check, in order. */
  check: string[];
}

interface ErrorRule {
  kind: string;
  /** Languages this rule applies to; empty means every language. */
  languages: ExplainableLanguage[];
  pattern: RegExp;
  meaning: string;
  likelyCause: string;
  check: string[];
}

const RULES: ErrorRule[] = [
  // ---- Python ----
  {
    kind: "IndentationError",
    languages: ["python"],
    pattern: /IndentationError|unexpected indent|expected an indented block|unindent does not match/i,
    meaning: "Python uses indentation (spaces at the start of a line) to group code, and some line is indented in a way Python cannot follow.",
    likelyCause: "A line inside a function, loop, or if-block is indented more or less than its neighbours, or tabs and spaces are mixed.",
    check: [
      "Look at the reported line and the lines just above it — lines in the same block should start with the same number of spaces.",
      "Use spaces only (the editor's tab setting inserts spaces); delete any tab characters at line starts.",
      "After a line ending with a colon, the next line must be indented further.",
    ],
  },
  {
    kind: "SyntaxError",
    languages: ["python"],
    pattern: /SyntaxError|invalid syntax|expected ':'|was never closed|unterminated string/i,
    meaning: "Python could not even read the code — a line is written in a way that breaks Python's grammar, so nothing ran.",
    likelyCause: "A missing colon after def/if/while/for, an unclosed bracket or quote, or = used where == (compare) was meant.",
    check: [
      "Check the reported line and the one above it for a missing colon at the end.",
      "Count brackets and quotes on the line — every opening one needs its closing partner.",
      "Inside a condition, comparison is == ; a single = assigns a value.",
    ],
  },
  {
    kind: "NameError",
    languages: ["python"],
    pattern: /NameError|is not defined/i,
    meaning: "The code used a name (a variable or function) that does not exist at that point — it was never created, or it was spelled differently when created.",
    likelyCause: "A typo in the name, using the variable before the line that creates it, or forgetting quotes around text so Python treats a word as a variable name.",
    check: [
      "Compare the spelling with where the name is first created — capitals matter.",
      "Make sure the line that creates it runs before the line that uses it.",
      "Text values need quotes: \"hello\" is text, hello is a variable name.",
    ],
  },
  {
    kind: "TypeError",
    languages: ["python"],
    pattern: /TypeError/i,
    meaning: "An operation was applied to a value of the wrong kind — for example adding text to a number, or calling something that is not a function.",
    likelyCause: "Mixing strings and numbers in arithmetic, passing the wrong number of arguments to a function, or using brackets on a value that cannot be indexed.",
    check: [
      "Read the message after \"TypeError:\" — it names the two kinds that clashed.",
      "Convert deliberately: str(x) makes text, int(x) makes a whole number.",
      "Check the function is called with the number of arguments it expects.",
    ],
  },
  {
    kind: "IndexError",
    languages: ["python"],
    pattern: /IndexError|list index out of range|string index out of range/i,
    meaning: "The code asked for a position in a list or string that does not exist — the index is past the end (or the list is empty).",
    likelyCause: "Looping one step too far (<= length instead of < length), or reading values[0] from an empty list.",
    check: [
      "Indexes run from 0 to length - 1; the length itself is one past the last item.",
      "If the list can be empty, check for that before reading its first or last item.",
      "Print the length and the index you asked for to see how far off they are.",
    ],
  },
  {
    kind: "ZeroDivisionError",
    languages: ["python"],
    pattern: /ZeroDivisionError|division by zero|modulo by zero/i,
    meaning: "The code divided (or took a remainder) by zero, which has no answer, so Python stopped.",
    likelyCause: "A variable used as the divisor became 0 — often a counter that counted down to zero, or an empty list's length.",
    check: [
      "Find the division on the reported line and see what the divisor can be.",
      "Guard it: only divide when the divisor is not zero, and decide what to return otherwise.",
    ],
  },
  {
    kind: "ValueError",
    languages: ["python"],
    pattern: /ValueError/i,
    meaning: "A value was the right kind but not usable — for example turning text that is not a number into a number.",
    likelyCause: "int(\"abc\")-style conversion of non-numeric text, or searching a list for a value it does not contain.",
    check: [
      "Read the message after \"ValueError:\" — it shows the value that failed.",
      "Check where that value came from; input text often needs cleaning before conversion.",
    ],
  },
  {
    kind: "AttributeError",
    languages: ["python"],
    pattern: /AttributeError/i,
    meaning: "The code asked a value for a method or property it does not have — for example calling .append on a number, or a misspelled method name.",
    likelyCause: "A typo in the method name, or the variable holds a different kind of value than expected (a string where a list was expected, or None from a function that returned nothing).",
    check: [
      "Check the method spelling: append, lower, strip, split are common ones.",
      "Print the value just before the failing line to confirm what kind it really is.",
      "If it is None, a function above probably printed its result instead of returning it.",
    ],
  },
  {
    kind: "EOFError",
    languages: ["python"],
    pattern: /EOFError|EOF when reading a line/i,
    meaning: "The code called input() but there was no more standard input to read.",
    likelyCause: "The standard input box is empty or has fewer lines than the number of input() calls, or the mission's hidden tests ran the function without stdin (input() is only for Run).",
    check: [
      "Put one line in the standard input box for each input() call, then Run again.",
      "For Submit, the function should use its parameters — hidden tests do not provide stdin.",
    ],
  },
  {
    kind: "RecursionError",
    languages: ["python"],
    pattern: /RecursionError|maximum recursion depth/i,
    meaning: "A function kept calling itself without ever stopping, until Python refused to go deeper.",
    likelyCause: "The base case is missing, never reached, or the recursive call does not move closer to it (for example calling with the same value).",
    check: [
      "Write the stopping case first: what input returns immediately, without another call?",
      "Check each recursive call passes a smaller/simpler value that eventually hits that case.",
    ],
  },
  // ---- JavaScript / TypeScript ----
  {
    kind: "ReferenceError",
    languages: ["javascript", "typescript"],
    pattern: /ReferenceError|is not defined/i,
    meaning: "The code used a name (a variable or function) that does not exist at that point — it was never declared, or it was spelled differently when declared.",
    likelyCause: "A typo in the name, using the variable before its let/const line, or forgetting quotes around text so JavaScript treats a word as a variable name.",
    check: [
      "Compare the spelling with where the name is declared — capitals matter.",
      "Make sure the declaration runs before the line that uses it.",
      "Text values need quotes: \"hello\" is text, hello is a variable name.",
    ],
  },
  {
    kind: "TypeError",
    languages: ["javascript", "typescript"],
    pattern: /TypeError|is not a function|Cannot read propert|Cannot set propert/i,
    meaning: "An operation was applied to a value of the wrong kind — calling something that is not a function, or reading a property of undefined/null.",
    likelyCause: "A misspelled method name, a variable that is undefined because a function returned nothing, or reading past the end of a list and using the missing value.",
    check: [
      "Read the message after \"TypeError:\" — it names what was wrong.",
      "Log the value just before the failing line to confirm what it really holds.",
      "If it is undefined, a function above probably logged its result instead of returning it.",
    ],
  },
  {
    kind: "SyntaxError",
    languages: ["javascript", "typescript"],
    pattern: /SyntaxError|Unexpected token|Unexpected identifier|Unexpected end of input/i,
    meaning: "JavaScript could not even read the code — a line breaks the grammar, so nothing ran.",
    likelyCause: "A missing closing brace or bracket, a missing comma, or a stray character.",
    check: [
      "Check the reported line and the lines above it — every { needs a matching }.",
      "Look for a missing comma between items in a list or object.",
      "An \"unexpected end of input\" usually means a closing brace is missing near the end.",
    ],
  },
  {
    kind: "RangeError",
    languages: ["javascript", "typescript"],
    pattern: /RangeError|Maximum call stack|call stack size exceeded/i,
    meaning: "A function kept calling itself without ever stopping, until the browser refused to go deeper.",
    likelyCause: "The base case is missing, never reached, or the recursive call does not move closer to it (for example calling with the same value).",
    check: [
      "Write the stopping case first: what input returns immediately, without another call?",
      "Check each recursive call passes a smaller/simpler value that eventually hits that case.",
    ],
  },
];

/** Extracts a 1-based line number from common raw-error formats. */
export function extractErrorLine(rawError: string): number | null {
  const patterns = [
    /line (\d+)/i, // Python traceback: File "<...>", line 4
    /<anonymous>:(\d+):\d+/,
    /:(\d+):\d+\)?\s*$/m,
  ];
  for (const pattern of patterns) {
    const match = rawError.match(pattern);
    if (match) {
      const line = Number(match[1]);
      if (Number.isInteger(line) && line > 0 && line < 100_000) return line;
    }
  }
  return null;
}

/**
 * Explains a raw local-run error in plain language, or returns null
 * when no known pattern matches (the UI then says so honestly and
 * still shows the raw error).
 */
export function explainError(rawError: string, language: ExplainableLanguage): ErrorExplanation | null {
  const text = rawError.trim();
  if (!text) return null;
  for (const rule of RULES) {
    if (rule.languages.length > 0 && !rule.languages.includes(language)) continue;
    if (rule.pattern.test(text)) {
      return {
        kind: rule.kind,
        line: extractErrorLine(text),
        meaning: rule.meaning,
        likelyCause: rule.likelyCause,
        check: [...rule.check],
      };
    }
  }
  return null;
}
