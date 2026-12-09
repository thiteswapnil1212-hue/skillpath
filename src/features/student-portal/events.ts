import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { assertLocalPersistenceAllowed } from "@/lib/persistence";
import { isDemoStudentIdentity } from "@/lib/auth/student-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
 * Records a learning event for the signed-in learner in Supabase, or in the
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
    const hasConfig = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    const demoIdentity = hasConfig && await isDemoStudentIdentity(learnerId);
    const supabase = demoIdentity ? null : await createSupabaseServerClient(learnerId);
    if (!supabase) {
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
    const { error } = await supabase.from("student_learning_events").insert({
      learner_id: learnerId,
      quiz_set_id: options?.assignmentId ?? null,
      topic_id: options?.topicId ?? null,
      event_type: type,
      concept_id: options?.conceptId ?? null,
      metadata: options?.metadata ?? null,
    });
    if (error) console.error("Learning event could not be recorded.", error);
  } catch (error) {
    console.error("Learning event could not be recorded.", error);
  }
}
