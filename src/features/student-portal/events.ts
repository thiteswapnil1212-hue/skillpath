import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { assertLocalPersistenceAllowed } from "@/lib/persistence";
import { isDemoStudentIdentity } from "@/lib/auth/student-session";
import { dbQuery, isNeonConfigured } from "@/lib/neon/server";

export type LearningEventType = "topic_opened" | "diagnostic_completed" | "explanation_viewed" | "concept_revisited" | "practice_completed" | "topic_completed" | "mission_started" | "mission_submitted" | "viva_completed";

export type StudentLearningEvent = {
  id: string;
  learnerId: string;
  assignmentId?: string;
  topicId?: string;
  type: LearningEventType;
  conceptId?: string;
  occurredAt: string;
  metadata?: Record<string, string | number | boolean>;
};

const eventsPath = path.join(process.cwd(), ".data", "student-portal", "events.json");

export async function listDemoStudentEvents(learnerId?: string): Promise<StudentLearningEvent[]> {
  assertLocalPersistenceAllowed("Student learning events", true);
  try {
    const parsed: unknown = JSON.parse(await readFile(eventsPath, "utf8"));
    if (!Array.isArray(parsed)) return [];
    const events = parsed as StudentLearningEvent[];
    return learnerId ? events.filter((event) => event.learnerId === learnerId) : events;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return [];
    throw error;
  }
}

export async function saveDemoStudentEvent(event: Omit<StudentLearningEvent, "id" | "occurredAt">): Promise<StudentLearningEvent> {
  const events = await listDemoStudentEvents();
  const stored = { ...event, id: randomUUID(), occurredAt: new Date().toISOString() };
  events.unshift(stored);
  await mkdir(path.dirname(eventsPath), { recursive: true });
  const temporaryPath = `${eventsPath}.${randomUUID()}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(events, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  await rename(temporaryPath, eventsPath);
  return stored;
}

/**
 * Records a learning event for the signed-in learner in Neon, or in the
 * demo store for demo sessions. Never throws: event recording is telemetry,
 * it must not fail the action it describes (a mission submit, a viva).
 * Mission/viva events carry the mission in metadata, not an assignment id.
 */
export async function recordStudentLearningEvent(
  learnerId: string,
  type: LearningEventType,
  options?: { assignmentId?: string; topicId?: string; conceptId?: string; metadata?: Record<string, string | number | boolean> },
): Promise<void> {
  try {
    const demoIdentity = isNeonConfigured() && await isDemoStudentIdentity(learnerId);
    if (demoIdentity || !isNeonConfigured()) {
      await saveDemoStudentEvent({
        learnerId,
        assignmentId: options?.assignmentId,
        topicId: options?.topicId,
        type,
        conceptId: options?.conceptId,
        metadata: options?.metadata,
      });
      return;
    }
    // Assignment events only land on a published quiz set whose topic
    // matches (the old insert policy); mission/viva events carry no quiz.
    await dbQuery(
      `insert into public.student_learning_events
         (id, learner_id, quiz_set_id, topic_id, event_type, concept_id, metadata)
       select $1::uuid, $2, $3::uuid, $4::uuid, $5, $6, $7::jsonb
       where $3::uuid is null
          or exists (
            select 1 from public.quiz_sets quiz
            where quiz.id = $3::uuid and quiz.topic_id = $4::uuid and quiz.status = 'published'
          )`,
      [
        randomUUID(), learnerId, options?.assignmentId ?? null,
        options?.topicId ?? null, type, options?.conceptId ?? null,
        JSON.stringify(options?.metadata ?? {}),
      ],
    );
  } catch (error) {
    console.error("Learning event could not be recorded.", error);
  }
}
