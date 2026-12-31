import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { apiFailure, apiSuccess } from "@/types/api";
import { LEARNING_MISSIONS } from "@/data/learning";
import { LEARNING_CONFIG } from "@/config/learning";
import { selectNextMission, updateConceptMastery } from "@/features/adaptive-learning";
import { getLearnerMastery, saveLearnerMastery } from "@/features/assessments/mastery-store";
import { getAssignmentForAttempt, listLearnerAttempts, saveAttempt, type AttemptRecord } from "@/features/teacher-portal/server-store";
import { checkRateLimit, rateLimitKey, rateLimitResponse } from "@/lib/rate-limit";
import { crossOriginResponse, isSameOriginRequest } from "@/lib/request-origin";
import { scoreQuestions } from "@/features/teacher-portal/scoring";
import { getStudentSession } from "@/lib/auth/student-session";
import { persistenceErrorDetails } from "@/lib/persistence";

const MAX_ATTEMPTS_PER_ASSIGNMENT = 5;
const bodySchema = z.object({
  idempotencyKey: z.string().min(8).max(120).optional(),
  answers: z.record(z.string().min(1).max(120), z.string().max(2_000)),
}).strict().superRefine((body, context) => {
  if (Object.keys(body.answers).length > 50) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["answers"], message: "Too many answers." });
  }
});

/**
 * The attempt primary key is a uuid column; a raw client idempotency key
 * (any string) 500s there. Derive a deterministic uuid from
 * learner+assignment+key so retries dedupe, other learners never collide,
 * and the column type is always satisfied.
 */
function attemptIdFor(learnerId: string, assignmentId: string, idempotencyKey?: string): string {
  if (!idempotencyKey) return randomUUID();
  const hash = createHash("sha256").update(`${learnerId}:${assignmentId}:${idempotencyKey}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-${(8 + (parseInt(hash[16], 16) % 4)).toString(16)}${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

export async function POST(request: Request, context: { params: Promise<{ assignmentId: string }> }): Promise<Response> {
  if (!isSameOriginRequest(request)) return crossOriginResponse();
  const limit = checkRateLimit(rateLimitKey(request, "assignment-attempt"), 30, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 }); }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return Response.json(apiFailure("INVALID_SUBMISSION", "Submit an answer for every question."), { status: 400 });
  const session = await getStudentSession();
  if (!session) return Response.json(apiFailure("STUDENT_AUTH_REQUIRED", "Sign in as a student before submitting work."), { status: 401 });
  const id = session.id;
  const { assignmentId } = await context.params;
  let assignment;
  try { assignment = await getAssignmentForAttempt(assignmentId, id, session.mode === "demo"); } catch (error) {
    const failure = persistenceErrorDetails(error, "ASSIGNMENT_READ_FAILED", error instanceof Error ? error.message : "Assignment could not be loaded.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }
  if (!assignment) return Response.json(apiFailure("ASSIGNMENT_UNAVAILABLE", "This assignment is not currently available."), { status: 404 });
  const answers = parsed.data.answers;
  if (assignment.questions.some((question) => !(question.id in answers))) return Response.json(apiFailure("INCOMPLETE_SUBMISSION", "Answer every question before submitting."), { status: 400 });
  const questionIds = new Set(assignment.questions.map((question) => question.id));
  if (Object.keys(answers).some((questionId) => !questionIds.has(questionId))) {
    return Response.json(apiFailure("INVALID_SUBMISSION", "Answers must match this assignment's questions."), { status: 400 });
  }
  if (assignment.questions.length === 0) return Response.json(apiFailure("ASSIGNMENT_UNAVAILABLE", "This assignment has no questions yet."), { status: 409 });
  // Retake cap: feedback reveals explanations, so unlimited retakes
  // brute-force the key. Five attempts is generous practice headroom.
  const priorAttempts = (await listLearnerAttempts(id, session.mode === "demo"))
    .filter((attempt) => attempt.assignmentId === assignmentId);
  const attemptId = attemptIdFor(id, assignmentId, parsed.data.idempotencyKey);
  const isRetry = priorAttempts.some((attempt) => attempt.id === attemptId);
  if (!isRetry && priorAttempts.length >= MAX_ATTEMPTS_PER_ASSIGNMENT) {
    return Response.json(apiFailure("ATTEMPT_LIMIT_REACHED", `You have used all ${MAX_ATTEMPTS_PER_ASSIGNMENT} attempts for this assignment. Review the feedback with your teacher.`), { status: 409 });
  }
  const responses = scoreQuestions(assignment.questions, answers);
  const attempt: AttemptRecord = { id: attemptId, assignmentId, learnerId: id, submittedAt: new Date().toISOString(), score: responses.filter((response) => response.correct).length, total: responses.length, learningStage: assignment.learningStage, responses };
  try {
    const saved = await saveAttempt(attempt, session.mode === "demo");
    const feedbackFor = (savedResponses: AttemptRecord["responses"]) => savedResponses.map((response) => ({ ...response, explanation: assignment.questions.find((question) => question.id === response.questionId)?.explanation ?? "Review the question source with your teacher." }));
    if (!saved.saved) return Response.json(apiSuccess({ duplicate: true, learningStage: saved.attempt.learningStage ?? assignment.learningStage, score: saved.attempt.score, total: saved.attempt.total, responses: saved.attempt.responses, feedback: feedbackFor(saved.attempt.responses) }));
    // Mastery counts the first attempt only: retakes after seeing
    // feedback are practice, not new evidence, and must not farm BKT.
    if (priorAttempts.length > 0) {
      const currentMastery = await getLearnerMastery(id) ?? [];
      return Response.json(apiSuccess({ duplicate: false, retake: true, learningStage: attempt.learningStage, score: attempt.score, total: attempt.total, responses, feedback: feedbackFor(responses), mastery: currentMastery, recommendation: null }));
    }
    const current = await getLearnerMastery(id) ?? [];
    const byConcept = new Map(current.map((item) => [item.conceptId, item]));
    for (const response of responses) {
      if (!response.conceptId) continue;
      const previous = byConcept.get(response.conceptId) ?? { conceptId: response.conceptId, probability: LEARNING_CONFIG.bkt.initialMastery };
      byConcept.set(response.conceptId, updateConceptMastery(previous, response.correct, LEARNING_CONFIG.bkt));
    }
    const mastery = [...byConcept.values()];
    await saveLearnerMastery(id, mastery);
    const masteryByConcept = Object.fromEntries(mastery.map((item) => [item.conceptId, item.probability]));
    const next = selectNextMission(LEARNING_MISSIONS, masteryByConcept, LEARNING_CONFIG.masteryThreshold);
    return Response.json(apiSuccess({ duplicate: false, learningStage: attempt.learningStage, score: attempt.score, total: attempt.total, responses, feedback: feedbackFor(responses), mastery, recommendation: next ? { mission: next.mission, reason: `Your latest ${assignment.topic} answers updated ${next.mission.conceptId} mastery; this mission is the least-mastered eligible prerequisite path.` } : null }));
  } catch (error) {
    const failure = persistenceErrorDetails(error, "SUBMISSION_SAVE_FAILED", error instanceof Error ? error.message : "Your attempt could not be saved.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }
}
