import type { ApiResponse } from "@/types/api";
import type { AssessmentAnswer, AssessmentQuestion, AssessmentResult } from "@/types/domain";

/**
 * Browser-safe assessments client. Answer keys and explanations live only
 * on the server (question-bank.ts); the browser receives public questions
 * and submits answers for server grading. Never import question-bank
 * from client code.
 */

async function readPayload<T>(response: Response, fallback: string): Promise<T> {
  const payload = await response.json().catch(() => null) as ApiResponse<T> | null;
  if (!response.ok || !payload?.ok) {
    throw new Error(payload && !payload.ok ? payload.error.message : fallback);
  }
  return payload.data;
}

export interface PublicQuestionsRequest {
  /** Concept ids for a practice draw; omit for the standard check-in. */
  conceptIds?: readonly string[];
  count?: number;
  /** Deterministic draw seed (daily challenge). */
  seed?: number;
}

export async function fetchPublicQuestions(
  request: PublicQuestionsRequest = {},
): Promise<AssessmentQuestion[]> {
  const params = new URLSearchParams();
  if (request.conceptIds && request.conceptIds.length > 0) {
    params.set("concepts", request.conceptIds.join(","));
  }
  if (request.count !== undefined) params.set("count", String(request.count));
  if (request.seed !== undefined && Number.isFinite(request.seed)) {
    params.set("seed", String(Math.trunc(request.seed)));
  }
  const query = params.toString();
  const response = await fetch(`/api/assessments/questions${query ? `?${query}` : ""}`, {
    cache: "no-store",
  });
  return readPayload<AssessmentQuestion[]>(response, "Questions could not be loaded. Try again.");
}

/**
 * Server-graded submission. The server resolves identity from the
 * session / signed anonymous cookie, scores against the hidden keys,
 * persists mastery, and only then returns explanations.
 */
export async function submitAssessmentAnswers(
  answers: readonly AssessmentAnswer[],
): Promise<AssessmentResult> {
  const response = await fetch("/api/assessments/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answers }),
  });
  return readPayload<AssessmentResult>(response, "Your answers could not be scored. Please try again.");
}
