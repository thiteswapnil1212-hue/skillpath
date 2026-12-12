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

export function generateVivaQuestions(sourceCode: string): VivaQuestion[] {
  const context = getQuestionContext(sourceCode);
  if (context) {
    return [
      {
        id: "loop-condition",
        prompt: `Your code checks \`${context.condition}\` in its loop. What does that condition test before each iteration, and when does the loop stop?`,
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

  // Fallback: no loop could be identified, but the function returns a
  // collection. Ask about the return path and the collection instead of
  // staying silent — the student still gets a viva to answer.
  // NOTE: /api/viva/evaluate only accepts exactly 3 answers, so these 2
  // fallback questions are display-only until that route accepts
  // 2-question vivas (follow-up, not part of this change).
  const returnContext = getReturnContext(sourceCode);
  if (!returnContext) return [];
  return buildGenericQuestions(returnContext);
}

export function prepareVivaForSubmit(sourceCode: string): { questions: VivaQuestion[]; message: string } {
  const questions = generateVivaQuestions(sourceCode);
  if (questions.length === 3) return { questions, message: "" };
  if (questions.length > 0) {
    return {
      questions,
      message: "We could not identify the loop in your code, so these questions focus on what your function returns and collects.",
    };
  }
  return {
    questions,
    message: "Could not identify the loop, return path, and collection in your code to generate explanation questions.",
  };
}

// Generic reflection questions for missions whose viva is not the
// countDown-specific 3-question set. The questions are the same generic
// return/collection pair as the no-loop fallback — no per-mission wording.
// NOTE: /api/viva/evaluate only accepts exactly 3 answers, and the arena
// only scores 3-question vivas, so these 2 questions are display-only
// reflection until that route accepts 2-question vivas (parked follow-up).
export function prepareGenericVivaForSubmit(sourceCode: string): { questions: VivaQuestion[]; message: string } {
  const returnContext = getReturnContext(sourceCode);
  if (!returnContext) {
    return {
      questions: [],
      message: "Could not identify the return path and collection in your code to generate explanation questions.",
    };
  }
  return {
    questions: buildGenericQuestions(returnContext),
    message: "These questions focus on what your function returns and collects. They are for reflection — viva scoring is available for “Count it down” for now.",
  };
}

function normalizeAnswer(answer: string): string {
  return answer.toLowerCase().replace(/\bone\b/g, "1").replace(/\bzero\b/g, "0").replace(/\s+/g, " ").trim();
}

function isLoopBoundExplained(answer: string, condition: string): boolean {
  const normalized = normalizeAnswer(answer);
  const conditionText = normalizeAnswer(condition);
  const namesCondition = normalized.includes(conditionText) || /\b(?:condition|loop|counter|cursor|number)\b/.test(normalized);
  const explainsInclusiveBound = /(?:at least 1|greater than or equal(?: to)? 1|>=\s*1|down to 1|until .{0,30}(?:below|less than) 1|stop(?:s)? .{0,30}(?:below|less than) 1|drop(?:s)? below 1|reach(?:es)? 0|become(?:s)? 0|stop(?:s)? .{0,30}\b0\b)/.test(normalized);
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
  return describesReturn && describesCollection && ((describesOnlyOne && hasOne) || isExactArray);
}

function isAccumulatorRoleExplained(answer: string, collectionName: string): boolean {
  const normalized = normalizeAnswer(answer);
  const namesCollection = normalized.includes(collectionName.toLowerCase())
    || /\b(?:array|list|collection)\b/.test(normalized);
  const describesRole = /\b(?:store|hold|contain|collect|accumulate|append)\w*\b/.test(normalized);
  const describesSequence = /\b(?:countdown|count down|from|down to|through|each|every|1)\b/.test(normalized);
  return namesCollection && describesRole && describesSequence;
}

export function evaluateVivaAnswers(sourceCode: string, answers: readonly VivaAnswer[]): VivaEvaluation[] {
  const context = getQuestionContext(sourceCode);
  if (!context) throw new TypeError("Could not identify the loop, return path, and collection in the submitted code.");

  const questions = generateVivaQuestions(sourceCode);
  const answerById = new Map(answers.map((item) => [item.questionId, normalizeAnswer(item.answer)]));
  const expectations: Record<string, { correct: (answer: string) => boolean; feedback: (passed: boolean) => string }> = {
    "loop-condition": {
      correct: (answer) => isLoopBoundExplained(answer, context.condition),
      feedback: (passed) => passed
        ? `Your loop checks \`${context.condition}\` before each iteration and stops when that condition is false.`
        : `Your code checks \`${context.condition}\` before each iteration; explain how that bound determines when it stops.`,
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

export function updateVivaMastery(
  currentMastery: readonly ConceptMastery[],
  evaluations: readonly VivaEvaluation[],
  now = new Date(),
  alreadyCounted = false,
): VivaMasteryUpdate {
  if (evaluations.length === 0) throw new TypeError("At least one viva evaluation is required.");
  const understandingScore = evaluations.reduce((sum, evaluation) => sum + evaluation.score, 0) / evaluations.length;
  if (alreadyCounted) {
    return { understandingScore, mastery: [...currentMastery], masteryCounted: false };
  }
  const previous = currentMastery.find((item) => item.conceptId === "loops") ?? {
    conceptId: "loops",
    probability: LEARNING_CONFIG.bkt.initialMastery,
  };
  const updated = updateConceptMastery(previous, understandingScore >= 0.6, LEARNING_CONFIG.bkt, now);
  return {
    understandingScore,
    mastery: [...currentMastery.filter((item) => item.conceptId !== "loops"), updated],
    masteryCounted: true,
  };
}
