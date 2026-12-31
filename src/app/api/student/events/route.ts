import { z } from "zod";
import { listPublishedAssignments } from "@/features/teacher-portal/server-store";
import { saveDemoStudentEvent } from "@/features/student-portal/events";
import { getStudentSession } from "@/lib/auth/student-session";
import { dbQuery, isNeonConfigured } from "@/lib/neon/server";
import { apiFailure, apiSuccess } from "@/types/api";
import { persistenceErrorDetails } from "@/lib/persistence";
import { checkRateLimit, rateLimitKey, rateLimitResponse } from "@/lib/rate-limit";
import { crossOriginResponse, isSameOriginRequest } from "@/lib/request-origin";
import { toIsoTimestamp } from "@/lib/neon/server";
import { LEARNING_MISSIONS, CONCEPT_TITLES } from "@/data/learning";
import { listLearnerAttempts } from "@/features/teacher-portal/server-store";

const eventSchema = z.object({
  assignmentId: z.string().uuid().optional(),
  topicId: z.string().uuid().optional(),
  type: z.enum(["topic_opened", "diagnostic_completed", "explanation_viewed", "concept_revisited", "practice_completed", "topic_completed", "mission_started", "mission_submitted", "viva_completed"]),
  conceptId: z.string().max(60).optional(),
  metadata: z.record(z.string().max(40), z.union([z.string().max(200), z.number(), z.boolean()])).optional(),
}).strict().superRefine((event, context) => {
  if (event.type.startsWith("mission_") || event.type === "viva_completed") {
    if (typeof event.metadata?.missionId !== "string" || event.metadata.missionId.length === 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["metadata", "missionId"], message: "Mission and viva events need metadata.missionId." });
    }
    return;
  }
  if (!event.assignmentId || !event.topicId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["assignmentId"], message: "Assignment events need assignmentId and topicId." });
  }
});

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return crossOriginResponse();
  const limit = checkRateLimit(rateLimitKey(request, "student-event"), 60, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
  const session = await getStudentSession();
  if (!session) return Response.json(apiFailure("STUDENT_AUTH_REQUIRED", "Sign in as a student before recording learning activity."), { status: 401 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 });
  }
  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) return Response.json(apiFailure("INVALID_EVENT", "The learning activity was not valid."), { status: 400 });
  if (parsed.data.conceptId && !(parsed.data.conceptId in CONCEPT_TITLES)) {
    return Response.json(apiFailure("INVALID_EVENT", "Unknown concept."), { status: 400 });
  }
  if (parsed.data.metadata && Object.keys(parsed.data.metadata).length > 10) {
    return Response.json(apiFailure("INVALID_EVENT", "Too much event metadata."), { status: 400 });
  }
  const missionId = parsed.data.metadata?.missionId;
  if ((parsed.data.type.startsWith("mission_") || parsed.data.type === "viva_completed")
    && (typeof missionId !== "string" || !LEARNING_MISSIONS.some((mission) => mission.id === missionId))) {
    return Response.json(apiFailure("INVALID_EVENT", "Unknown mission."), { status: 400 });
  }
  // Completion events are evidence, not claims: diagnostic/practice/topic
  // completion requires a real recorded attempt on that assignment.
  if (["diagnostic_completed", "practice_completed", "topic_completed"].includes(parsed.data.type)) {
    const attempts = await listLearnerAttempts(session.id, session.mode === "demo");
    if (!attempts.some((attempt) => attempt.assignmentId === parsed.data.assignmentId)) {
      return Response.json(apiFailure("EVENT_NOT_EARNED", "Complete the assignment before recording it as done."), { status: 409 });
    }
  }

  try {
    // Mission and viva events are not tied to a published assignment, so they
    // skip the availability check below; assignment events still need one.
    const isMissionEvent = parsed.data.type.startsWith("mission_") || parsed.data.type === "viva_completed";
    let assignment: { id: string; topicId: string } | undefined;
    if (!isMissionEvent) {
      const assignments = await listPublishedAssignments(session.mode === "demo");
      assignment = assignments.find((item) => item.id === parsed.data.assignmentId && item.topicId === parsed.data.topicId);
      if (!assignment) return Response.json(apiFailure("TOPIC_UNAVAILABLE", "This published topic is no longer available."), { status: 404 });
    }

    const event = { learnerId: session.id, assignmentId: assignment?.id, topicId: assignment?.topicId, type: parsed.data.type, conceptId: parsed.data.conceptId, metadata: parsed.data.metadata };
    if (session.mode === "demo") {
      const stored = await saveDemoStudentEvent(event);
      return Response.json(apiSuccess({ id: stored.id, occurredAt: stored.occurredAt }));
    }

    if (!isNeonConfigured()) return Response.json(apiFailure("STORAGE_UNAVAILABLE", "Learning activity storage is unavailable."), { status: 503 });
    const rows = await dbQuery<{ id: unknown; occurred_at: unknown }>(
      `insert into public.student_learning_events
         (id, learner_id, quiz_set_id, topic_id, event_type, concept_id, metadata)
       values ($1, $2, $3, $4, $5, $6, $7::jsonb)
       returning id, occurred_at`,
      [
        crypto.randomUUID(), session.id,
        assignment?.id ?? null,
        assignment?.topicId ?? null,
        parsed.data.type, parsed.data.conceptId ?? null,
        JSON.stringify(parsed.data.metadata ?? {}),
      ],
    );
    const row = rows?.[0];
    if (!row) throw new Error("Could not save learning event.");
    return Response.json(apiSuccess({ id: String(row.id), occurredAt: toIsoTimestamp(row.occurred_at) ?? new Date().toISOString() }));
  } catch (error) {
    const failure = persistenceErrorDetails(error, "LEARNING_EVENT_SAVE_FAILED", error instanceof Error ? error.message : "Learning activity could not be saved.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }
}
