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
const MAX_DEMO_EVENTS = 2_000;
// In-memory mirror for read-only serverless filesystems; writes are
// serialised so concurrent saves cannot lose each other's events.
let memoryEvents: StudentLearningEvent[] | null = null;
let writeQueue: Promise<void> = Promise.resolve();

async function withWriteLock<T>(operation: () => Promise<T>): Promise<T> {
  const previous = writeQueue;
  let release!: () => void;
  writeQueue = new Promise<void>((resolve) => { release = resolve; });
  await previous;
  try { return await operation(); } finally { release(); }
}

export async function listDemoStudentEvents(learnerId?: string): Promise<StudentLearningEvent[]> {
  assertLocalPersistenceAllowed("Student learning events", true);
  if (memoryEvents) return learnerId ? memoryEvents.filter((event) => event.learnerId === learnerId) : [...memoryEvents];
  try {
    const parsed: unknown = JSON.parse(await readFile(eventsPath, "utf8"));
    if (!Array.isArray(parsed)) return [];
    const events = parsed as StudentLearningEvent[];
    return learnerId ? events.filter((event) => event.learnerId === learnerId) : events;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && ["ENOENT", "EROFS", "EACCES", "EPERM"].includes(String(error.code))) return [];
    throw error;
  }
}

export async function saveDemoStudentEvent(event: Omit<StudentLearningEvent, "id" | "occurredAt">): Promise<StudentLearningEvent> {
  return withWriteLock(async () => {
    const events = await listDemoStudentEvents();
    const stored = { ...event, id: randomUUID(), occurredAt: new Date().toISOString() };
    events.unshift(stored);
    memoryEvents = events.slice(0, MAX_DEMO_EVENTS);
    try {
      await mkdir(path.dirname(eventsPath), { recursive: true });
      const temporaryPath = `${eventsPath}.${randomUUID()}.tmp`;
      await writeFile(temporaryPath, `${JSON.stringify(memoryEvents, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
      await rename(temporaryPath, eventsPath);
    } catch {
      // Read-only filesystem: in-memory mirror is the store.
    }
    return stored;
  });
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
