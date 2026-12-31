import {
  claimVivaAttemptOnce,
  getOrCreateLearnerId,
  getLearnerMastery,
  releaseVivaAttemptClaim,
  saveLearnerMastery,
} from "@/features/assessments/mastery-store";
import { evaluateVivaAnswers, updateVivaMastery } from "@/features/viva/viva";
import { MISSION_CONCEPTS } from "@/features/code-execution/mastery";
import { apiFailure, apiSuccess } from "@/types/api";
import type { ConceptMastery, VivaEvaluation } from "@/types/domain";
import { generateGenericVivaQuestions, generateVivaQuestions } from "@/features/viva/viva";
import { readBoundedJson } from "@/features/code-execution/handler";
import { validateCodeExecutionRequest } from "@/features/code-execution/validation";
import { persistenceErrorDetails } from "@/lib/persistence";
import { checkRateLimit, rateLimitKey, rateLimitResponse } from "@/lib/rate-limit";

interface VivaEvaluateRequest {
  language: "typescript" | "javascript" | "python";
  sourceCode: string;
  answers: { questionId: string; answer: string }[];
  // Claim key for the once-per-mission mastery count. The countDown
  // mission keeps its historical "countdown" key so attempts counted
  // before per-mission keys existed are not counted again.
  missionId: string;
}

const MISSION_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

function parseVivaRequest(value: unknown): VivaEvaluateRequest | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  const source = validateCodeExecutionRequest({
    language: candidate.language,
    sourceCode: candidate.sourceCode,
  });
  if (!source.ok || !Array.isArray(candidate.answers) || (candidate.answers.length !== 2 && candidate.answers.length !== 3)) return null;
  if (candidate.missionId !== undefined
    && (typeof candidate.missionId !== "string" || !MISSION_ID_PATTERN.test(candidate.missionId))) return null;
  if (!candidate.answers.every((answer) => {
    if (!answer || typeof answer !== "object" || Array.isArray(answer)) return false;
    const item = answer as Record<string, unknown>;
    return typeof item.questionId === "string"
      && typeof item.answer === "string"
      && item.answer.trim().length > 0
      && item.answer.length <= 2_000;
  })) return null;
  // 3 answers score the countDown viva; 2 answers score the generic
  // reflection pair (return/collection, or base-case/recursive-step).
  // Question ids must match the set generated from the submitted source.
  const questions = candidate.answers.length === 3
    ? generateVivaQuestions(source.data.sourceCode)
    : generateGenericVivaQuestions(source.data.sourceCode);
  if (questions.length !== candidate.answers.length) return null;
  const expectedQuestionIds = new Set(questions.map((question) => question.id));
  const receivedQuestionIds = candidate.answers.map((answer) => (answer as Record<string, unknown>).questionId);
  if (
    new Set(receivedQuestionIds).size !== questions.length
    || receivedQuestionIds.some((questionId) => typeof questionId !== "string" || !expectedQuestionIds.has(questionId))
  ) return null;

  const requestedMissionId = candidate.missionId as string | undefined;
  // Invented mission ids must not mint unlimited once-per-mission claims:
  // only real arena missions (plus the historical countdown key) count.
  if (requestedMissionId && requestedMissionId !== "countdown" && !(requestedMissionId in MISSION_CONCEPTS)) return null;
  return {
    language: source.data.language,
    sourceCode: source.data.sourceCode,
    answers: candidate.answers as VivaEvaluateRequest["answers"],
    missionId: !requestedMissionId || requestedMissionId === "loop-count" ? "countdown" : requestedMissionId,
  };
}

export async function POST(request: Request): Promise<Response> {
  // Generous for normal study use; this only stops runaway clients from
  // hammering evaluation and mastery persistence in a loop.
  const limit = checkRateLimit(rateLimitKey(request, "viva-evaluate"), 30, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const parsed = await readBoundedJson(request);
  if (!parsed.ok) return Response.json(parsed.error, { status: parsed.status });

  const input = parseVivaRequest(parsed.data);
  if (!input) {
    return Response.json(apiFailure("INVALID_VIVA_REQUEST", "Provide valid source code and one non-empty answer for each viva question (up to 2,000 characters each)."), { status: 400 });
  }

  let evaluations: VivaEvaluation[];
  try {
    evaluations = evaluateVivaAnswers(input.sourceCode, input.answers);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The viva answers could not be evaluated.";
    return Response.json(apiFailure("INVALID_VIVA_SOURCE", message), { status: 400 });
  }

  let learnerId: string;
  let currentMastery: ConceptMastery[];
  try {
    learnerId = await getOrCreateLearnerId();
    currentMastery = await getLearnerMastery(learnerId) ?? [];
  } catch (error) {
    console.error("Could not load mastery for viva evaluation.", error);
    const failure = persistenceErrorDetails(error, "MASTERY_PERSISTENCE_FAILED", "Viva answers were evaluated, but saved mastery could not be loaded.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }

  let claimed: boolean;
  try {
    claimed = await claimVivaAttemptOnce(learnerId, input.missionId);
  } catch (error) {
    console.error("Could not record viva attempt.", error);
    const failure = persistenceErrorDetails(error, "MASTERY_PERSISTENCE_FAILED", "Viva answers were evaluated, but the counted attempt could not be recorded.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }

  const conceptMissionId = input.missionId === "countdown" ? "loop-count" : input.missionId;
  const update = updateVivaMastery(currentMastery, evaluations, new Date(), !claimed, MISSION_CONCEPTS[conceptMissionId] ?? ["loops"]);
  if (!claimed) {
    return Response.json(apiSuccess({
      ...update,
      message: `This learner's viva attempt for the ${input.missionId} mission was already counted; mastery was not updated again.`,
      evaluations,
    }));
  }

  try {
    await saveLearnerMastery(learnerId, update.mastery);
  } catch (error) {
    console.error("Could not save mastery for viva evaluation.", error);
    try {
      await releaseVivaAttemptClaim(learnerId, input.missionId);
    } catch (releaseError) {
      console.error("Could not release the failed viva attempt claim.", releaseError);
    }
    const failure = persistenceErrorDetails(error, "MASTERY_PERSISTENCE_FAILED", "Viva answers were evaluated, but mastery could not be saved.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }

  return Response.json(apiSuccess({ evaluations, ...update }));
}
