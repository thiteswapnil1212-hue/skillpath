import { scoreAssessment } from "@/features/assessments/question-bank";
import { checkRateLimit, rateLimitKey, rateLimitKeyForIdentity, rateLimitResponse } from "@/lib/rate-limit";
import { CookieSecretNotConfiguredError } from "@/lib/auth/signed-cookie";
import { getLearnerMastery, getOrCreateLearnerId, saveLearnerMastery } from "@/features/assessments/mastery-store";
import { apiFailure, apiSuccess } from "@/types/api";
import type { AssessmentAnswer } from "@/types/domain";
import { persistenceErrorDetails } from "@/lib/persistence";
import { crossOriginResponse, isSameOriginRequest } from "@/lib/request-origin";

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return crossOriginResponse();
  const limit = checkRateLimit(rateLimitKey(request, "assessment-submit"), 20, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 });
  }

  if (!body || typeof body !== "object" || !Array.isArray((body as { answers?: unknown }).answers)) {
    return Response.json(apiFailure("INVALID_ANSWERS", "Provide an answers array."), { status: 400 });
  }

  const answers = (body as { answers: unknown[] }).answers;
  // The check-in bank holds 30 questions, so 30 is the hard cap.
  if (answers.length === 0 || answers.length > 30) {
    return Response.json(apiFailure("INVALID_ANSWERS", "Submit between 1 and 30 answers."), { status: 400 });
  }
  if (answers.some((answer) => !answer || typeof answer !== "object"
      || typeof (answer as Record<string, unknown>).questionId !== "string"
      || ((answer as Record<string, unknown>).questionId as string).length > 80
      || typeof (answer as Record<string, unknown>).choiceId !== "string"
      || ((answer as Record<string, unknown>).choiceId as string).length > 20)) {
    return Response.json(apiFailure("INVALID_ANSWERS", "Each answer needs a questionId and choiceId."), { status: 400 });
  }

  // Identity is session-derived (signed-in account), a signed demo
  // cookie, or a signed anonymous cookie — never a claimed id from the
  // request. Answers are graded here against server-only keys.
  let learnerId: string;
  let currentMastery;
  try {
    learnerId = await getOrCreateLearnerId();
    const identityLimit = checkRateLimit(rateLimitKeyForIdentity(request, "assessment-submit", learnerId), 30, 60_000);
    if (!identityLimit.allowed) return rateLimitResponse(identityLimit.retryAfterSeconds);
    currentMastery = await getLearnerMastery(learnerId) ?? [];
  } catch (error) {
    if (error instanceof CookieSecretNotConfiguredError) {
      return Response.json(apiFailure(error.code, error.message), { status: 503 });
    }
    console.error("Learner mastery could not be loaded.", error);
    const failure = persistenceErrorDetails(error, "MASTERY_PERSISTENCE_FAILED", "Your assessment could not load saved mastery.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }

  let result;
  try {
    result = scoreAssessment(answers as AssessmentAnswer[], currentMastery);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Answers could not be scored.";
    return Response.json(apiFailure("INVALID_ANSWERS", message), { status: 400 });
  }

  try {
    await saveLearnerMastery(learnerId, result.mastery);
    return Response.json(apiSuccess({ ...result, persistence: "saved" as const }));
  } catch (error) {
    console.error("Assessment mastery could not be persisted.", error);
    const failure = persistenceErrorDetails(error, "MASTERY_PERSISTENCE_FAILED", "Your assessment was scored, but mastery could not be saved.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }
}
