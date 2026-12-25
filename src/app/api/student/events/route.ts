import { z } from "zod";
import { listPublishedAssignments } from "@/features/teacher-portal/server-store";
import { saveDemoStudentEvent } from "@/features/student-portal/events";
import { getStudentSession } from "@/lib/auth/student-session";
import { dbQuery, isNeonConfigured } from "@/lib/neon/server";
import { apiFailure, apiSuccess } from "@/types/api";
import { persistenceErrorDetails } from "@/lib/persistence";

const eventSchema = z.object({
  assignmentId: z.string().min(1).optional(),
  topicId: z.string().uuid().optional(),
  type: z.enum(["topic_opened", "diagnostic_completed", "explanation_viewed", "concept_revisited", "practice_completed", "topic_completed", "mission_started", "mission_submitted", "viva_completed"]),
  conceptId: z.string().max(120).optional(),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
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
  const session = await getStudentSession();
  if (!session) return Response.json(apiFailure("STUDENT_AUTH_REQUIRED", "Sign in as a student before recording learning activity."), { status: 401 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 });
  }
  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) return Response.json(apiFailure("INVALID_EVENT", "The learning activity was not valid."), { status: 400 });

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

    const event = { learnerId: session.id, assignmentId: assignment?.id ?? parsed.data.assignmentId, topicId: assignment?.topicId ?? parsed.data.topicId, type: parsed.data.type, conceptId: parsed.data.conceptId, metadata: parsed.data.metadata };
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
        assignment?.id ?? parsed.data.assignmentId ?? null,
        assignment?.topicId ?? parsed.data.topicId ?? null,
        parsed.data.type, parsed.data.conceptId ?? null,
        JSON.stringify(parsed.data.metadata ?? {}),
      ],
    );
    const row = rows?.[0];
    if (!row) throw new Error("Could not save learning event.");
    return Response.json(apiSuccess({ id: String(row.id), occurredAt: String(row.occurred_at) }));
  } catch (error) {
    const failure = persistenceErrorDetails(error, "LEARNING_EVENT_SAVE_FAILED", error instanceof Error ? error.message : "Learning activity could not be saved.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }
}
