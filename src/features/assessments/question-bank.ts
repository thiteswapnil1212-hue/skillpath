// SERVER-ONLY: this module holds every check-in answer key and
// explanation. Client components must use
// src/features/assessments/client-api.ts (public questions + server
// grading) and never import this file — importing it in a browser bundle
// would ship the keys to every student.
if (typeof window !== "undefined") {
  throw new Error("question-bank is server-only; use the assessments API from the browser.");
}

import type { AssessmentAnswer, AssessmentQuestion, AssessmentResult, ConceptMastery } from "@/types/domain";
import { LEARNING_CONFIG } from "@/config/learning";
import { updateConceptMastery } from "@/features/adaptive-learning/bkt";

interface BankQuestion extends AssessmentQuestion {
  correctChoiceId: string;
  explanation: string;
}

// Check-in bank: 30 original questions, five per concept across all six
// concepts, so every concept is measured. A check-in serves two
// questions per concept (12 total), chosen at random from the five, so
// repeat check-ins are not identical and a concept answered correctly twice
// honestly reaches the prerequisite threshold (one correct answer alone
// only reaches ~0.60, below the 0.65 bar).
const QUESTION_BANK: readonly BankQuestion[] = [
  {
    id: "variables-1",
    prompt: "What value does `score` hold after this code runs?\n\nlet score = 2;\nscore = score + 3;",
    choices: [{ id: "a", text: "5" }, { id: "b", text: "2" }, { id: "c", text: "3" }, { id: "d", text: "23" }],
    conceptId: "variables",
    difficulty: "starter",
    correctChoiceId: "a",
    explanation: "The current value is 2, then 3 is added to it, so score becomes 5.",
  },
  {
    id: "variables-2",
    prompt: "What value does `b` hold after this code runs?\n\nlet a = 4;\nlet b = a;\na = 9;",
    choices: [{ id: "a", text: "9" }, { id: "b", text: "4" }, { id: "c", text: "13" }, { id: "d", text: "undefined" }],
    conceptId: "variables",
    difficulty: "developing",
    correctChoiceId: "b",
    explanation: "b copies the value 4 when it is assigned. Changing a afterwards does not change b.",
  },
  {
    id: "variables-3",
    prompt: "What value does `x` hold after this code runs?\n\nlet x = 3;\nx = x * 2;\nx = x + 1;",
    choices: [{ id: "a", text: "6" }, { id: "b", text: "8" }, { id: "c", text: "7" }, { id: "d", text: "4" }],
    conceptId: "variables",
    difficulty: "stretch",
    correctChoiceId: "c",
    explanation: "x starts at 3, doubles to 6, then increases by 1 to become 7.",
  },
  {
    id: "conditionals-1",
    prompt: "When will the message `Ready` be printed?\n\nif (lives > 0) {\n  console.log('Ready');\n}",
    choices: [{ id: "a", text: "Only when lives is 0" }, { id: "b", text: "Every time, regardless of lives" }, { id: "c", text: "When lives is less than 0" }, { id: "d", text: "When lives is greater than 0" }],
    conceptId: "conditionals",
    difficulty: "starter",
    correctChoiceId: "d",
    explanation: "The body runs only when the condition `lives > 0` is true.",
  },
  {
    id: "conditionals-2",
    prompt: "What is printed?\n\nlet marks = 40;\nif (marks > 40) {\n  console.log('Pass');\n} else {\n  console.log('Retry');\n}",
    choices: [{ id: "a", text: "Retry" }, { id: "b", text: "Pass" }, { id: "c", text: "Both Pass and Retry" }, { id: "d", text: "Nothing" }],
    conceptId: "conditionals",
    difficulty: "developing",
    correctChoiceId: "a",
    explanation: "40 is not greater than 40, so the condition is false and the else branch prints Retry.",
  },
  {
    id: "conditionals-3",
    prompt: "What is printed?\n\nlet age = 17;\nlet hasId = true;\nif (age >= 18 && hasId) {\n  console.log('Enter');\n} else if (hasId) {\n  console.log('Wait');\n} else {\n  console.log('No');\n}",
    choices: [{ id: "a", text: "Enter" }, { id: "b", text: "Wait" }, { id: "c", text: "No" }, { id: "d", text: "Enter and Wait" }],
    conceptId: "conditionals",
    difficulty: "stretch",
    correctChoiceId: "b",
    explanation: "age >= 18 is false, so the first branch is skipped. hasId is true, so the else-if branch prints Wait.",
  },
  {
    id: "loops-1",
    prompt: "How many times does this loop print a number?\n\nfor (let i = 0; i < 4; i++) {\n  console.log(i);\n}",
    choices: [{ id: "a", text: "3 times" }, { id: "b", text: "5 times" }, { id: "c", text: "4 times" }, { id: "d", text: "It never runs" }],
    conceptId: "loops",
    difficulty: "starter",
    correctChoiceId: "c",
    explanation: "The loop visits i = 0, 1, 2, and 3. It stops before i reaches 4.",
  },
  {
    id: "loops-2",
    prompt: "What value does `total` hold after this loop?\n\nlet total = 0;\nfor (let i = 1; i <= 3; i++) {\n  total = total + i;\n}",
    choices: [{ id: "a", text: "3" }, { id: "b", text: "5" }, { id: "c", text: "10" }, { id: "d", text: "6" }],
    conceptId: "loops",
    difficulty: "developing",
    correctChoiceId: "d",
    explanation: "total adds 1, then 2, then 3, ending at 6.",
  },
  {
    id: "loops-3",
    prompt: "What value does `count` hold after this loop?\n\nlet count = 0;\nfor (let i = 0; i < 10; i += 3) {\n  count = count + 1;\n}",
    choices: [{ id: "a", text: "4" }, { id: "b", text: "3" }, { id: "c", text: "9" }, { id: "d", text: "10" }],
    conceptId: "loops",
    difficulty: "stretch",
    correctChoiceId: "a",
    explanation: "i takes the values 0, 3, 6, and 9, so the body runs 4 times.",
  },
  {
    id: "arrays-1",
    prompt: "What does this code print?\n\nlet colors = ['red', 'green', 'blue'];\nconsole.log(colors[1]);",
    choices: [{ id: "a", text: "red" }, { id: "b", text: "green" }, { id: "c", text: "blue" }, { id: "d", text: "undefined" }],
    conceptId: "arrays",
    difficulty: "starter",
    correctChoiceId: "b",
    explanation: "Indexes start at 0, so colors[1] is the second element, 'green'.",
  },
  {
    id: "arrays-2",
    prompt: "What does this code print?\n\nlet nums = [5, 8, 13];\nconsole.log(nums[nums.length - 1]);",
    choices: [{ id: "a", text: "5" }, { id: "b", text: "8" }, { id: "c", text: "13" }, { id: "d", text: "3" }],
    conceptId: "arrays",
    difficulty: "developing",
    correctChoiceId: "c",
    explanation: "nums.length is 3, so the index is 2, which holds the last element, 13.",
  },
  {
    id: "arrays-3",
    prompt: "What does this code print?\n\nlet a = [1, 2, 3];\na.push(4);\nconsole.log(a[0] + a[3]);",
    choices: [{ id: "a", text: "4" }, { id: "b", text: "7" }, { id: "c", text: "undefined" }, { id: "d", text: "5" }],
    conceptId: "arrays",
    difficulty: "stretch",
    correctChoiceId: "d",
    explanation: "After push, a is [1, 2, 3, 4], so a[0] + a[3] is 1 + 4 = 5.",
  },
  {
    id: "functions-1",
    prompt: "What does this code print?\n\nfunction double(n) {\n  return n * 2;\n}\nconsole.log(double(6));",
    choices: [{ id: "a", text: "12" }, { id: "b", text: "6" }, { id: "c", text: "8" }, { id: "d", text: "undefined" }],
    conceptId: "functions",
    difficulty: "starter",
    correctChoiceId: "a",
    explanation: "double(6) runs the body with n = 6 and returns 6 * 2 = 12.",
  },
  {
    id: "functions-2",
    prompt: "What does this code print?\n\nfunction greet(name) {\n  return 'Hi ' + name;\n}\nconsole.log(greet('Asha'));",
    choices: [{ id: "a", text: "Hi name" }, { id: "b", text: "Hi Asha" }, { id: "c", text: "Asha" }, { id: "d", text: "undefined" }],
    conceptId: "functions",
    difficulty: "developing",
    correctChoiceId: "b",
    explanation: "The argument 'Asha' fills the parameter name, so the function returns 'Hi Asha'.",
  },
  {
    id: "functions-3",
    prompt: "What does this code print?\n\nfunction add(a, b) {\n  return a + b;\n}\nconsole.log(add(add(1, 2), 3));",
    choices: [{ id: "a", text: "3" }, { id: "b", text: "5" }, { id: "c", text: "6" }, { id: "d", text: "123" }],
    conceptId: "functions",
    difficulty: "stretch",
    correctChoiceId: "c",
    explanation: "The inner add(1, 2) returns 3, then the outer add(3, 3) returns 6.",
  },
  {
    id: "array-iteration-1",
    prompt: "What value does `total` hold after this loop?\n\nlet total = 0;\nfor (const value of [2, 4, 6]) {\n  total = total + value;\n}",
    choices: [{ id: "a", text: "6" }, { id: "b", text: "10" }, { id: "c", text: "24" }, { id: "d", text: "12" }],
    conceptId: "array-iteration",
    difficulty: "starter",
    correctChoiceId: "d",
    explanation: "The loop visits 2, 4, and 6, so total ends at 2 + 4 + 6 = 12.",
  },
  {
    id: "array-iteration-2",
    prompt: "What value does `count` hold after this loop?\n\nlet count = 0;\nfor (const value of [1, 5, 2, 8]) {\n  if (value > 3) {\n    count = count + 1;\n  }\n}",
    choices: [{ id: "a", text: "2" }, { id: "b", text: "1" }, { id: "c", text: "3" }, { id: "d", text: "4" }],
    conceptId: "array-iteration",
    difficulty: "developing",
    correctChoiceId: "a",
    explanation: "Only 5 and 8 are greater than 3, so count increases twice.",
  },
  {
    id: "array-iteration-3",
    prompt: "What does this code print?\n\nlet result = [];\nfor (const value of [1, 2, 3]) {\n  result.push(value * 2);\n}\nconsole.log(result[2]);",
    choices: [{ id: "a", text: "2" }, { id: "b", text: "6" }, { id: "c", text: "4" }, { id: "d", text: "undefined" }],
    conceptId: "array-iteration",
    difficulty: "stretch",
    correctChoiceId: "b",
    explanation: "result becomes [2, 4, 6], so result[2] is 6.",
  },
  {
    id: "variables-4",
    prompt: "What value does `total` hold after this code runs?\n\nlet price = 50;\nlet total = price;\ntotal = total - 10;",
    choices: [{ id: "a", text: "50" }, { id: "b", text: "10" }, { id: "c", text: "40" }, { id: "d", text: "60" }],
    conceptId: "variables",
    difficulty: "starter",
    correctChoiceId: "c",
    explanation: "total copies 50, then 10 is subtracted, leaving 40. price itself does not change.",
  },
  {
    id: "variables-5",
    prompt: "What value does `name` hold after this code runs?\n\nlet name = 'Asha';\nname = name + ' Rao';",
    choices: [{ id: "a", text: "Asha" }, { id: "b", text: "Rao" }, { id: "c", text: "undefined" }, { id: "d", text: "Asha Rao" }],
    conceptId: "variables",
    difficulty: "developing",
    correctChoiceId: "d",
    explanation: "Joining strings with + appends ' Rao' to the current value, giving 'Asha Rao'.",
  },
  {
    id: "conditionals-4",
    prompt: "What is printed?\n\nlet temp = 30;\nif (temp >= 30) {\n  console.log('Hot');\n} else {\n  console.log('Cool');\n}",
    choices: [{ id: "a", text: "Hot" }, { id: "b", text: "Cool" }, { id: "c", text: "Both" }, { id: "d", text: "Nothing" }],
    conceptId: "conditionals",
    difficulty: "starter",
    correctChoiceId: "a",
    explanation: "30 >= 30 is true, so the first branch prints Hot.",
  },
  {
    id: "conditionals-5",
    prompt: "What is printed?\n\nlet n = 7;\nif (n % 2 === 0) {\n  console.log('Even');\n} else {\n  console.log('Odd');\n}",
    choices: [{ id: "a", text: "Even" }, { id: "b", text: "Odd" }, { id: "c", text: "7" }, { id: "d", text: "Nothing" }],
    conceptId: "conditionals",
    difficulty: "developing",
    correctChoiceId: "b",
    explanation: "7 % 2 leaves remainder 1, not 0, so the else branch prints Odd.",
  },
  {
    id: "loops-4",
    prompt: "What value does `result` hold after this loop?\n\nlet result = 1;\nfor (let i = 1; i <= 4; i++) {\n  result = result * i;\n}",
    choices: [{ id: "a", text: "10" }, { id: "b", text: "4" }, { id: "c", text: "24" }, { id: "d", text: "16" }],
    conceptId: "loops",
    difficulty: "developing",
    correctChoiceId: "c",
    explanation: "result multiplies by 1, 2, 3, then 4: 1 \u00d7 2 \u00d7 3 \u00d7 4 = 24.",
  },
  {
    id: "loops-5",
    prompt: "How many times does this loop print?\n\nlet n = 8;\nwhile (n > 1) {\n  console.log(n);\n  n = n / 2;\n}",
    choices: [{ id: "a", text: "2 times" }, { id: "b", text: "4 times" }, { id: "c", text: "8 times" }, { id: "d", text: "3 times" }],
    conceptId: "loops",
    difficulty: "stretch",
    correctChoiceId: "d",
    explanation: "n is 8, then 4, then 2 \u2014 three prints. Next n becomes 1 and the loop stops.",
  },
  {
    id: "arrays-4",
    prompt: "What does this code print?\n\nlet scores = [10, 20, 30];\nscores[1] = 25;\nconsole.log(scores[0] + scores[1]);",
    choices: [{ id: "a", text: "35" }, { id: "b", text: "30" }, { id: "c", text: "55" }, { id: "d", text: "25" }],
    conceptId: "arrays",
    difficulty: "developing",
    correctChoiceId: "a",
    explanation: "scores[1] becomes 25, so scores[0] + scores[1] is 10 + 25 = 35.",
  },
  {
    id: "arrays-5",
    prompt: "What does this code print?\n\nlet items = ['pen', 'book'];\nconsole.log(items.length);",
    choices: [{ id: "a", text: "1" }, { id: "b", text: "2" }, { id: "c", text: "3" }, { id: "d", text: "undefined" }],
    conceptId: "arrays",
    difficulty: "starter",
    correctChoiceId: "b",
    explanation: "The list holds two values, so its length is 2.",
  },
  {
    id: "functions-4",
    prompt: "What does this code print?\n\nfunction square(n) {\n  return n * n;\n}\nconsole.log(square(3) + square(4));",
    choices: [{ id: "a", text: "7" }, { id: "b", text: "49" }, { id: "c", text: "25" }, { id: "d", text: "12" }],
    conceptId: "functions",
    difficulty: "developing",
    correctChoiceId: "c",
    explanation: "square(3) is 9 and square(4) is 16, so the sum is 25.",
  },
  {
    id: "functions-5",
    prompt: "What does this code print?\n\nfunction shout(word) {\n  console.log(word);\n}\nconsole.log(shout('Hi'));",
    choices: [{ id: "a", text: "Hi" }, { id: "b", text: "undefined" }, { id: "c", text: "Nothing" }, { id: "d", text: "Hi, then undefined" }],
    conceptId: "functions",
    difficulty: "stretch",
    correctChoiceId: "d",
    explanation: "shout prints Hi but returns nothing, so the outer console.log prints undefined.",
  },
  {
    id: "array-iteration-4",
    prompt: "What value does `biggest` hold after this loop?\n\nlet biggest = 0;\nfor (const value of [3, 9, 4]) {\n  if (value > biggest) {\n    biggest = value;\n  }\n}",
    choices: [{ id: "a", text: "9" }, { id: "b", text: "3" }, { id: "c", text: "4" }, { id: "d", text: "16" }],
    conceptId: "array-iteration",
    difficulty: "developing",
    correctChoiceId: "a",
    explanation: "biggest rises to 3, then 9, and 4 does not beat it, so it ends at 9.",
  },
  {
    id: "array-iteration-5",
    prompt: "What does this code print?\n\nlet words = [];\nfor (const value of [1, 2, 3]) {\n  if (value % 2 === 1) {\n    words.push(value);\n  }\n}\nconsole.log(words.length);",
    choices: [{ id: "a", text: "1" }, { id: "b", text: "2" }, { id: "c", text: "3" }, { id: "d", text: "0" }],
    conceptId: "array-iteration",
    difficulty: "stretch",
    correctChoiceId: "b",
    explanation: "Only the odd values 1 and 3 are pushed, so the list length is 2.",
  },
];

export const CHECK_IN_BANK_SIZE = QUESTION_BANK.length;
export const CHECK_IN_QUESTIONS_PER_CONCEPT = 2;

function toPublicQuestion(
  question: BankQuestion,
  random: () => number = Math.random,
): AssessmentQuestion {
  // Shuffle choice order per serving so the correct position carries no
  // pattern. Choice ids travel with their text, so server scoring by id
  // is unaffected.
  const choices = [...question.choices];
  for (let index = choices.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.min(index, Math.floor(random() * (index + 1)));
    [choices[index], choices[swapIndex]] = [choices[swapIndex], choices[index]];
  }
  return {
    id: question.id,
    prompt: question.prompt,
    choices,
    conceptId: question.conceptId,
    difficulty: question.difficulty,
  };
}

/**
 * One check-in: two questions per concept (12 total), chosen at random
 * from the five in the bank for that concept. `random` is injectable so
 * tests can pin the selection. Correct answers never leave this module
 * through the public questions.
 */
export function getPublicQuestions(random: () => number = Math.random): AssessmentQuestion[] {
  const conceptIds = [...new Set(QUESTION_BANK.map((question) => question.conceptId))];
  return conceptIds.flatMap((conceptId) => {
    const pool = QUESTION_BANK.filter((question) => question.conceptId === conceptId);
    const shuffled = [...pool];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.min(index, Math.floor(random() * (index + 1)));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled.slice(0, CHECK_IN_QUESTIONS_PER_CONCEPT).map((question) => toPublicQuestion(question, random));
  });
}

export function scoreAssessment(
  answers: readonly AssessmentAnswer[],
  currentMastery: readonly ConceptMastery[] = [],
  now = new Date(),
): AssessmentResult {
  if (!Array.isArray(answers) || answers.length === 0 || answers.length > QUESTION_BANK.length) {
    throw new TypeError(`Submit between 1 and ${QUESTION_BANK.length} answers.`);
  }

  const submittedIds = answers.map((answer) => answer.questionId);
  if (new Set(submittedIds).size !== submittedIds.length) throw new TypeError("Each question must be answered once.");

  const answerById = new Map(answers.map((answer) => [answer.questionId, answer.choiceId]));
  const askedQuestions = QUESTION_BANK.filter((question) => answerById.has(question.id));
  if (askedQuestions.length !== answers.length) {
    throw new TypeError("Every answer must match a question in the check-in bank.");
  }

  const masteryByConcept = new Map(currentMastery.map((item) => [item.conceptId, item]));
  const results = askedQuestions.map((question) => {
    const choiceId = answerById.get(question.id);
    if (!choiceId || !question.choices.some((choice) => choice.id === choiceId)) {
      throw new TypeError(`A valid choice is required for question ${question.id}.`);
    }
    const previous = masteryByConcept.get(question.conceptId) ?? {
      conceptId: question.conceptId,
      probability: LEARNING_CONFIG.bkt.initialMastery,
    };
    masteryByConcept.set(
      question.conceptId,
      updateConceptMastery(previous, choiceId === question.correctChoiceId, LEARNING_CONFIG.bkt, now),
    );
    return {
      questionId: question.id,
      correct: choiceId === question.correctChoiceId,
      correctChoiceId: question.correctChoiceId,
      explanation: question.explanation,
    };
  });

  return {
    attemptId: `demo-${now.getTime()}`,
    score: results.filter((result) => result.correct).length,
    total: results.length,
    completedAt: now.toISOString(),
    persistence: "demo",
    answers: results,
    mastery: [...masteryByConcept.values()],
  };
}

/**
 * Practice/mock-test questions: a shuffled draw from the chosen concepts
 * only. Public shape — correct answers never leave this module here;
 * scoring goes through scoreAssessment like the check-in.
 */
export function getPracticeQuestions(
  conceptIds: readonly string[],
  count: number,
  random: () => number = Math.random,
): AssessmentQuestion[] {
  const wanted = new Set(conceptIds);
  const pool = QUESTION_BANK.filter((question) => wanted.has(question.conceptId));
  const shuffled = [...pool];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.min(index, Math.floor(random() * (index + 1)));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  const limit = Math.max(0, Math.min(Math.floor(count) || 0, shuffled.length));
  return shuffled.slice(0, limit).map((question) => toPublicQuestion(question, random));
}

export type BankDifficulty = "starter" | "developing" | "stretch";

/**
 * Teacher quiz builder draw: chosen concepts and difficulties only.
 * Public shape — answer keys never leave this module here; the teacher
 * preview route returns exactly this shape.
 */
export function getBankQuizQuestions(
  conceptIds: readonly string[],
  difficulties: readonly BankDifficulty[],
  count: number,
  random: () => number = Math.random,
): AssessmentQuestion[] {
  const concepts = new Set(conceptIds);
  const levels = new Set(difficulties);
  const pool = QUESTION_BANK.filter(
    (question) => concepts.has(question.conceptId) && (!question.difficulty || levels.has(question.difficulty)),
  );
  const shuffled = [...pool];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.min(index, Math.floor(random() * (index + 1)));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  const limit = Math.max(0, Math.min(Math.floor(count) || 0, shuffled.length));
  return shuffled.slice(0, limit).map((question) => toPublicQuestion(question, random));
}

export interface BankQuizAssignmentQuestion {
  id: string;
  type: "mcq";
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  subject: string;
  topic: string;
  conceptId: string;
  difficulty: "foundation" | "intermediate" | "advanced";
  source: { documentId: string; documentName: string; page: null; excerpt: string };
  generationStatus: "grounded";
  reviewStatus: "reviewed";
}

const BANK_DIFFICULTY_MAP: Record<BankDifficulty, BankQuizAssignmentQuestion["difficulty"]> = {
  starter: "foundation",
  developing: "intermediate",
  stretch: "advanced",
};

/**
 * Server-only: turn chosen bank question ids into assignment questions with
 * answer keys, so a teacher can publish a bank quiz without keys ever
 * being sent to a browser. Unknown ids are dropped; callers must check
 * the returned count matches what they asked for.
 */
export function buildBankQuizAssignmentQuestions(
  questionIds: readonly string[],
  subject: string,
  topic: string,
): BankQuizAssignmentQuestion[] {
  const wanted = new Set(questionIds);
  return QUESTION_BANK.filter((question) => wanted.has(question.id)).map((question) => {
    const correct = question.choices.find((choice) => choice.id === question.correctChoiceId);
    return {
      id: `bank-${question.id}`,
      type: "mcq" as const,
      prompt: question.prompt,
      options: question.choices.map((choice) => choice.text),
      correctAnswer: correct?.text ?? question.choices[0].text,
      explanation: question.explanation,
      subject,
      topic,
      conceptId: question.conceptId,
      difficulty: BANK_DIFFICULTY_MAP[question.difficulty ?? "developing"],
      source: {
        documentId: "skillpath-question-bank",
        documentName: "SkillPath question bank",
        page: null,
        excerpt: "Original SkillPath practice question from the built-in bank.",
      },
      generationStatus: "grounded" as const,
      reviewStatus: "reviewed" as const,
    };
  });
}
