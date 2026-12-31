import type { GeneratedQuestion } from "./contracts";

export interface ScoredResponse {
  questionId: string;
  response: string;
  correct: boolean;
  topic: string;
  difficulty: GeneratedQuestion["difficulty"];
  conceptId: string | null;
}

function normalize(value: string): string {
  // Unicode-aware: stripping everything outside a-z0-9 turned Devanagari
  // (and other non-Latin) answers into "" and auto-passed them against
  // an equally stripped key ("" === "").
  return value.normalize("NFKC").trim().toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function scoreQuestions(questions: readonly GeneratedQuestion[], answers: Readonly<Record<string, string>>): ScoredResponse[] {
  return questions.map((question) => {
    const response = (answers[question.id] ?? "").trim();
    return {
      questionId: question.id,
      response,
      correct: normalize(response).length > 0 && normalize(response) === normalize(question.correctAnswer),
      topic: question.topic,
      difficulty: question.difficulty,
      conceptId: question.conceptId,
    };
  });
}
