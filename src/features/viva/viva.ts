import { LEARNING_CONFIG } from "@/config/learning";
import { updateConceptMastery } from "@/features/adaptive-learning/bkt";
import type { ConceptMastery, VivaEvaluation, VivaQuestion } from "@/types/domain";

export interface VivaAnswer {
  questionId: string;
  answer: string;
}

interface VivaQuestionContext {
  condition: string;
  returnExpression: string;
  collectionName: string;
  inputName: string;
}

interface VivaReturnContext {
  returnExpression: string;
  collectionName: string;
  inputName: string;
}

export interface VivaMasteryUpdate {
  understandingScore: number;
  mastery: ConceptMastery[];
  masteryCounted: boolean;
}

function captureFirst(sourceCode: string, patterns: readonly RegExp[]): string | undefined {
  for (const pattern of patterns) {
    const match = sourceCode.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return undefined;
}

// Pick the return that carries the built-up value. An early guard return
// such as `return -1` (factorial's negative case) must not shadow the final
// accumulator return (`return result`), so prefer the first return whose
// expression starts with an identifier; literal keywords do not count.
function pickReturnExpression(sourceCode: string): string | undefined {
  const expressions = [...sourceCode.matchAll(/\breturn\s+([^;\n}]+)/g)]
    .map((match) => match[1].trim())
    .filter(Boolean);
  const literalKeywords = new Set(["true", "false", "null", "undefined", "None", "True", "False"]);
  const identifierReturn = expressions.find((expression) => {
    const head = expression.match(/^[A-Za-z_$][\w$]*/)?.[0];
    return head !== undefined && !literalKeywords.has(head);
  });
  return identifierReturn ?? expressions[0];
}

function getReturnContext(sourceCode: string): VivaReturnContext | null {
  const returnExpression = pickReturnExpression(sourceCode);
  const inputName = captureFirst(sourceCode, [
    /\bfunction\s+[A-Za-z_$][\w$]*\s*\(\s*([A-Za-z_$][\w$]*)/,
    /\bdef\s+[A-Za-z_]\w*\s*\(\s*([A-Za-z_]\w*)/,
    /\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*\(\s*([A-Za-z_$][\w$]*)/,
    /\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*([A-Za-z_$][\w$]*)\s*=>/,
  ]);
  const returnedCollection = returnExpression?.match(/^[A-Za-z_$][\w$]*/)?.[0];
  const collectionName = returnedCollection ?? captureFirst(sourceCode, [
    /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*\[\s*\]/,
    /^\s*([A-Za-z_]\w*)\s*=\s*\[\s*\]/m,
  ]);

  if (!returnExpression || !collectionName || !inputName) return null;
  return { returnExpression, collectionName, inputName };
}

function getQuestionContext(sourceCode: string): VivaQuestionContext | null {
  const condition = captureFirst(sourceCode, [
    /\bfor\s+[A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*\s+in\s+([^:\n]+):/,
    /\bfor\s*\([^;]*;\s*([^;]+);/,
    /\bwhile\s*\(([^)]+)\)/,
    /\bwhile\s+([^:\n]+):/,
  ]);
  const returnContext = getReturnContext(sourceCode);
  if (!condition || !returnContext) return null;
  return { condition, ...returnContext };
}

function buildGenericQuestions(returnContext: VivaReturnContext): VivaQuestion[] {
  return [
    {
      id: "return-path",
      prompt: `What does the \`return ${returnContext.returnExpression}\` path return when the function finishes?`,
      conceptId: "loops",
    },
    {
      id: "accumulator-role",
      prompt: `What does your \`${returnContext.collectionName}\` collection hold when the function finishes?`,
      conceptId: "loops",
    },
  ];
}

interface RecursiveContext {
  functionName: string;
  recursiveExpression: string;
  baseExpression?: string;
}

// A purely recursive solution has no loop and often no collection, so the
// return/collection pair cannot describe it. Identify the self-call in a
// return expression and the non-recursive return that stops it, so the
// questions can ask about the base case and the recursive step instead.
function getRecursiveContext(sourceCode: string): RecursiveContext | null {
  const functionName = captureFirst(sourceCode, [
    /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/,
    /\bdef\s+([A-Za-z_]\w*)\s*\(/,
    /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(/,
    /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?[A-Za-z_$][\w$]*\s*=>/,
  ]);
  if (!functionName) return null;
  const expressions = [...sourceCode.matchAll(/\breturn\s+([^;\n}]+)/g)]
    .map((match) => match[1].trim())
    .filter(Boolean);
  const callPattern = new RegExp(`\\b${functionName}\\s*\\(`);
  const recursiveExpression = expressions.find((expression) => callPattern.test(expression));
  if (!recursiveExpression) return null;
  // The last non-recursive return is the base case; earlier ones are
  // usually input guards such as factorial's `return -1`.
  const baseExpression = expressions.filter((expression) => !callPattern.test(expression)).at(-1);
  return { functionName, recursiveExpression, baseExpression };
}

function buildRecursiveQuestions(context: RecursiveContext): VivaQuestion[] {
  const basePrompt = context.baseExpression
    ? `Your function calls itself. What does the \`return ${context.baseExpression}\` path do, and when does the recursion stop?`
    : `Your function calls itself in \`return ${context.recursiveExpression}\`. Which input stops the recursion, and what is returned then?`;
  return [
    {
      id: "base-case",
      prompt: basePrompt,
      conceptId: "loops",
    },
    {
      id: "recursive-step",
      prompt: `In \`return ${context.recursiveExpression}\`, what does the recursive \`${context.functionName}(...)\` call give back, and how does your code combine it into the final answer?`,
      conceptId: "loops",
    },
  ];
}

// The 2-question generic viva for any mission: recursive shapes get
// base-case/recursive-step questions, everything else gets the
// return/collection pair. Returns [] when neither can be identified.
export function generateGenericVivaQuestions(sourceCode: string): VivaQuestion[] {
  const recursive = getRecursiveContext(sourceCode);
  if (recursive) return buildRecursiveQuestions(recursive);
  const returnContext = getReturnContext(sourceCode);
  if (!returnContext) return [];
  return buildGenericQuestions(returnContext);
}

export function generateVivaQuestions(sourceCode: string): VivaQuestion[] {
  const context = getQuestionContext(sourceCode);
  if (context) {
    return [
      {
        id: "loop-condition",
        prompt: context.condition.trim().startsWith("range(") ? `Your loop runs over \`${context.condition}\`. Which values does it produce, and when does the loop stop?` : `Your code checks \`${context.condition}\` in its loop. What does that condition test before each iteration, and when does the loop stop?`,
        conceptId: "loops",
      },
      {
        id: "return-path",
        prompt: `When \`${context.inputName}\` is 1, what does the \`return ${context.returnExpression}\` path return?`,
        conceptId: "loops",
      },
      {
        id: "accumulator-role",
        prompt: `What does your \`${context.collectionName}\` collection hold when the function finishes?`,
        conceptId: "loops",
      },
    ];
  }

  // Fallback: no loop could be identified. Ask the generic pair instead
  // of staying silent — return/collection questions, or base-case and
  // recursive-step questions for a recursive solution.
  return generateGenericVivaQuestions(sourceCode);
}

export function prepareVivaForSubmit(sourceCode: string): { questions: VivaQuestion[]; message: string } {
  const questions = generateVivaQuestions(sourceCode);
  if (questions.length === 3) return { questions, message: "" };
  if (questions.length > 0) {
    return {
      questions,
      message: questions[0].id === "base-case"
        ? "Your solution calls itself instead of looping, so these questions focus on the base case and the recursive step."
        : "We could not identify the loop in your code, so these questions focus on what your function returns and collects.",
    };
  }
  return {
    questions,
    message: "Could not identify the loop, return path, and collection in your code to generate explanation questions.",
  };
}

// Generic reflection questions for missions whose viva is not the
// countDown-specific 3-question set. The questions are the same generic
// pair as the no-loop fallback — return/collection, or base-case and
// recursive-step for recursive solutions. No per-mission wording. These
// 2 questions are scored by the same heuristic as the 3-question viva,
// locally or through /api/viva/evaluate.
export function prepareGenericVivaForSubmit(sourceCode: string): { questions: VivaQuestion[]; message: string } {
  const questions = generateGenericVivaQuestions(sourceCode);
  if (questions.length === 0) {
    return {
      questions: [],
      message: "Could not identify the return path and collection in your code to generate explanation questions.",
    };
  }
  return {
    questions,
    message: questions[0].id === "base-case"
      ? "Your solution calls itself, so these questions focus on the base case and the recursive step. They are for reflection — answer them to get heuristic feedback."
      : "These questions focus on what your function returns and collects. They are for reflection — answer them to get heuristic feedback.",
  };
}

function normalizeAnswer(answer: string): string {
  return answer.toLowerCase().replace(/\bone\b/g, "1").replace(/\bzero\b/g, "0").replace(/\s+/g, " ").trim();
}

function isLoopBoundExplained(answer: string, condition: string): boolean {
  const normalized = normalizeAnswer(answer);
  const conditionText = normalizeAnswer(condition);
  const namesCondition = normalized.includes(conditionText) || /\b(?:condition|loop|counter|cursor|number|range|values?|start|step|down|decreas\w*|each)\b/.test(normalized);
  const explainsInclusiveBound = /(?:at least 1|greater than or equal(?: to)? 1|>=\s*1|down to 1|until .{0,30}(?:below|less than) 1|stop(?:s)? .{0,30}(?:below|less than) 1|drop(?:s)? below 1|reach(?:es)? 0|become(?:s)? 0|stop(?:s)? .{0,30}\b0\b|range .{0,40}(?:exclud\w*|not includ\w*|before) 0|last (?:value|number) is 1|ends? (?:at|with) 1|goes? down to 1|count\w* down)/.test(normalized);
  const explainsLoopBehavior = /\b(?:loop|repeat|iterate|continue|stops?|ends?|until|while|condition)\b/.test(normalized);
  const contradictsBound = /(?:stop|end|finish)(?:s)? .{0,20}(?:at|when it reaches?) 1\b/.test(normalized);
  return namesCondition && explainsInclusiveBound && explainsLoopBehavior && !contradictsBound;
}

function isReturnPathExplained(answer: string): boolean {
  const normalized = normalizeAnswer(answer);
  const describesReturn = /\b(?:return|returns|produce|produces|yield|yields|contain|contains|has)\b/.test(normalized);
  const describesCollection = /\b(?:array|list|collection|sequence)\b/.test(normalized);
  const describesOnlyOne = /\b(?:only|single|one|1)\b/.test(normalized)
    && /\b(?:item|element|value|number)\b/.test(normalized);
  const hasOne = /\b1\b/.test(normalized);
  const isExactArray = /\[\s*1\s*\]/.test(normalized);
  return (describesReturn || isExactArray) && (describesCollection || isExactArray) && ((describesOnlyOne && hasOne) || isExactArray || (hasOne && /\b(?:only|single|just)\b/.test(normalized)));
}

function isAccumulatorRoleExplained(answer: string, collectionName: string): boolean {
  const normalized = normalizeAnswer(answer);
  const namesCollection = normalized.includes(collectionName.toLowerCase())
    || /\b(?:array|list|collection)\b/.test(normalized);
  const describesRole = /\b(?:store|hold|contain|collect|accumulate|append|add|build|keep|save|push|grow|fill)\w*\b/.test(normalized);
  const describesSequence = /\b(?:countdown|count down|from|down to|through|each|every|values?|numbers?|sequence|order|1)\b/.test(normalized);
  return namesCollection && describesRole && describesSequence;
}

function isGenericReturnPathExplained(answer: string, collectionName: string): boolean {
  const normalized = normalizeAnswer(answer);
  const describesReturn = /\b(?:return|returns|returned|produce|produces|give|gives|yield|yields|result|answer|value)\b/.test(normalized);
  const namesValue = normalized.includes(collectionName.toLowerCase())
    || /\b(?:result|answer|value|collection|list|array|total|count|sum)\b/.test(normalized);
  return describesReturn && namesValue;
}

function isGenericAccumulatorRoleExplained(answer: string, collectionName: string): boolean {
  const normalized = normalizeAnswer(answer);
  const namesCollection = normalized.includes(collectionName.toLowerCase())
    || /\b(?:collection|list|array|result|value|total|count|sum)\b/.test(normalized);
  const describesRole = /\b(?:store|hold|contain|collect|accumulate|build|keep|track|count|add|grow|update)\w*\b/.test(normalized);
  return namesCollection && describesRole;
}

function isBaseCaseExplained(answer: string): boolean {
  const normalized = normalizeAnswer(answer);
  const describesStop = /\b(?:stop|stops|stopping|base|smallest|empty|reach|reaches|end|ends|when|until)\b/.test(normalized);
  const describesReturn = /\b(?:return|returns|value|result|1|0|empty)\b/.test(normalized);
  return describesStop && describesReturn;
}

function isRecursiveStepExplained(answer: string, functionName: string): boolean {
  const normalized = normalizeAnswer(answer);
  const describesCall = normalized.includes(functionName.toLowerCase())
    || /\b(?:itself|recursive|recursion|smaller|again|repeat|call|calls)\b/.test(normalized);
  const describesCombine = /\b(?:multiply|multiplies|add|adds|combine|combines|build|builds|result|answer|value|times|plus)\b/.test(normalized);
  return describesCall && describesCombine;
}

// Heuristic scoring for the generic 2-question viva. Same contract as the
// 3-question path: local keyword checks only, evaluatedBy "heuristic",
// feedback quotes identifiers from the submitted code.
function evaluateGenericVivaAnswers(sourceCode: string, answers: readonly VivaAnswer[]): VivaEvaluation[] {
  const questions = generateGenericVivaQuestions(sourceCode);
  if (questions.length === 0) {
    throw new TypeError("Could not identify the return path and collection in the submitted code.");
  }
  const answerById = new Map(answers.map((item) => [item.questionId, normalizeAnswer(item.answer)]));
  const recursive = getRecursiveContext(sourceCode);
  const returnContext = getReturnContext(sourceCode);
  const expectations: Record<string, { correct: (answer: string) => boolean; feedback: (passed: boolean) => string }> = {};

  if (recursive && questions[0].id === "base-case") {
    expectations["base-case"] = {
      correct: isBaseCaseExplained,
      feedback: (passed) => passed
        ? `The recursion stops at the base case${recursive.baseExpression ? ` and executes \`return ${recursive.baseExpression}\`` : ""} instead of calling \`${recursive.functionName}\` again.`
        : `Explain which input stops the recursion${recursive.baseExpression ? ` and reaches \`return ${recursive.baseExpression}\`` : ""} instead of another \`${recursive.functionName}\` call.`,
    };
    expectations["recursive-step"] = {
      correct: (answer) => isRecursiveStepExplained(answer, recursive.functionName),
      feedback: (passed) => passed
        ? `Each \`${recursive.functionName}(...)\` call returns the answer for a smaller input, and \`return ${recursive.recursiveExpression}\` combines it into the final result.`
        : `In \`return ${recursive.recursiveExpression}\`, describe what the recursive \`${recursive.functionName}(...)\` call returns and how your code combines it.`,
    };
  } else if (returnContext) {
    expectations["return-path"] = {
      correct: (answer) => isGenericReturnPathExplained(answer, returnContext.collectionName),
      feedback: (passed) => passed
        ? `The code executes \`return ${returnContext.returnExpression}\`, handing the finished \`${returnContext.collectionName}\` value back to the caller.`
        : `The return path executes \`return ${returnContext.returnExpression}\`; explain what value \`${returnContext.collectionName}\` holds for the caller when the function finishes.`,
    };
    expectations["accumulator-role"] = {
      correct: (answer) => isGenericAccumulatorRoleExplained(answer, returnContext.collectionName),
      feedback: (passed) => passed
        ? `Your \`${returnContext.collectionName}\` value builds up as the function runs and is what gets returned.`
        : `Your code builds up \`${returnContext.collectionName}\` before returning it; describe what it holds by the time the function finishes.`,
    };
  }

  return questions.map((question) => {
    const answer = answerById.get(question.id) ?? "";
    const expectation = expectations[question.id];
    const passed = expectation ? expectation.correct(answer) : false;
    return {
      questionId: question.id,
      score: passed ? 1 : 0,
      feedback: expectation
        ? expectation.feedback(passed)
        : "This question could not be scored against your code.",
      evaluatedBy: "heuristic",
    };
  });
}

export function evaluateVivaAnswers(sourceCode: string, answers: readonly VivaAnswer[]): VivaEvaluation[] {
  // The generic viva is the 2-question pair; the countDown viva is the
  // 3-question set below, unchanged.
  if (answers.length === 2) return evaluateGenericVivaAnswers(sourceCode, answers);
  const context = getQuestionContext(sourceCode);
  if (!context) throw new TypeError("Could not identify the loop, return path, and collection in the submitted code.");

  const questions = generateVivaQuestions(sourceCode);
  const answerById = new Map(answers.map((item) => [item.questionId, normalizeAnswer(item.answer)]));
  const expectations: Record<string, { correct: (answer: string) => boolean; feedback: (passed: boolean) => string }> = {
    "loop-condition": {
      correct: (answer) => isLoopBoundExplained(answer, context.condition),
      feedback: (passed) => context.condition.trim().startsWith("range(")
        ? (passed
          ? `Your loop runs over \`${context.condition}\` — range produces those values one by one, and the loop stops when the values run out.`
          : `Your loop runs over \`${context.condition}\`; explain which values range produces and why the loop stops after the last one.`)
        : (passed
          ? `Your loop checks \`${context.condition}\` before each iteration and stops when that condition is false.`
          : `Your code checks \`${context.condition}\` before each iteration; explain how that bound determines when it stops.`),
    },
    "return-path": {
      correct: isReturnPathExplained,
      feedback: (passed) => passed
        ? `The code executes \`return ${context.returnExpression}\`; with \`${context.inputName}\` equal to 1, the collection contains the single value 1.`
        : `The return path executes \`return ${context.returnExpression}\`. With \`${context.inputName}\` equal to 1, explain why it produces the one-item result [1].`,
    },
    "accumulator-role": {
      correct: (answer) => isAccumulatorRoleExplained(answer, context.collectionName),
      feedback: (passed) => passed
        ? `Your \`${context.collectionName}\` collection accumulates the countdown values and is returned by the function.`
        : `Your code uses \`${context.collectionName}\` as the collection returned by \`${context.returnExpression}\`; describe which countdown values it holds.`,
    },
  };

  return questions.map((question) => {
    const answer = answerById.get(question.id) ?? "";
    const expectation = expectations[question.id];
    const passed = expectation.correct(answer);
    return {
      questionId: question.id,
      score: passed ? 1 : 0,
      feedback: expectation.feedback(passed),
      evaluatedBy: "heuristic",
    };
  });
}

// Credits the viva result to the concepts of the mission that was actually
// submitted (MISSION_CONCEPTS), not always "loops" — a viva on an arrays or
// variables mission must move that concept's estimate. The default keeps
// the historical countDown behaviour for callers without a mission.
export function updateVivaMastery(
  currentMastery: readonly ConceptMastery[],
  evaluations: readonly VivaEvaluation[],
  now = new Date(),
  alreadyCounted = false,
  conceptIds: readonly string[] = ["loops"],
): VivaMasteryUpdate {
  if (evaluations.length === 0) throw new TypeError("At least one viva evaluation is required.");
  const understandingScore = evaluations.reduce((sum, evaluation) => sum + evaluation.score, 0) / evaluations.length;
  if (alreadyCounted) {
    return { understandingScore, mastery: [...currentMastery], masteryCounted: false };
  }
  const mastery = new Map(currentMastery.map((item) => [item.conceptId, item]));
  for (const conceptId of conceptIds) {
    const previous = mastery.get(conceptId) ?? {
      conceptId,
      probability: LEARNING_CONFIG.bkt.initialMastery,
    };
    mastery.set(conceptId, updateConceptMastery(previous, understandingScore >= 0.6, LEARNING_CONFIG.bkt, now));
  }
  return {
    understandingScore,
    mastery: [...mastery.values()],
    masteryCounted: true,
  };
}
