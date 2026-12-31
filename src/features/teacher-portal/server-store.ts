import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { dbQuery, isNeonConfigured, toIsoTimestamp } from "@/lib/neon/server";
import { cookies } from "next/headers";
import { getStudentSession } from "@/lib/auth/student-session";
import { isDemoTeacherId } from "@/lib/auth/teacher-session";
import { verifyIdentityCookie } from "@/lib/auth/signed-cookie";
import { assertLocalPersistenceAllowed } from "@/lib/persistence";
import { visualExplanationSchema, type GeneratedQuestion, type TeacherDocument, type TeacherQuizSet } from "./contracts";
import { assertTeacherOwnsClasses, getQuizSetClassIdsMap, setQuizSetClasses } from "@/features/classes/classes";
import { listDemoStudentProfiles } from "@/features/student-portal/demo-profile-store";
import { listDemoStudentEvents, type StudentLearningEvent } from "@/features/student-portal/events";

interface AttemptRecord {
  id: string;
  assignmentId: string;
  learnerId: string;
  submittedAt: string;
  score: number;
  total: number;
  learningStage?: "diagnostic" | "practice";
  responses: Array<{ questionId: string; response: string; correct: boolean; topic: string; difficulty: string; conceptId: string | null }>;
}

interface DemoState {
  documents: TeacherDocument[];
  assignments: TeacherQuizSet[];
  attempts: AttemptRecord[];
}

const EMPTY_STATE: DemoState = { documents: [], assignments: [], attempts: [] };
const statePath = path.join(process.cwd(), ".data", "teacher-portal", "state.json");

// Demo state lives in memory first: on serverless hosts (Vercel) the
// filesystem is read-only, so the .data file is only a best-effort local
// mirror. Publishing must never fail with EROFS in demo mode.
const memoryStore = globalThis as typeof globalThis & { __skillpathDemoState?: DemoState };
function memoryState(): DemoState {
  memoryStore.__skillpathDemoState ??= { documents: [], assignments: [], attempts: [] };
  return memoryStore.__skillpathDemoState;
}

async function readDemoState(): Promise<DemoState> {
  assertLocalPersistenceAllowed("Teacher and student records", true);
  try {
    const parsed: unknown = JSON.parse(await readFile(statePath, "utf8"));
    if (!parsed || typeof parsed !== "object") return { ...EMPTY_STATE };
    const state = parsed as Partial<DemoState>;
    return {
      documents: Array.isArray(state.documents) ? state.documents : [],
      assignments: Array.isArray(state.assignments) ? state.assignments.map((assignment) => ({
        ...assignment,
        topicId: assignment.topicId ?? assignment.id,
        learningStage: assignment.learningStage ?? "diagnostic",
      })) : [],
      attempts: Array.isArray(state.attempts) ? state.attempts : [],
    };
  } catch {
    // Missing file or read-only filesystem: serve the in-memory demo state.
    const memory = memoryState();
    return { documents: [...memory.documents], assignments: [...memory.assignments], attempts: [...memory.attempts] };
  }
}

async function writeDemoState(state: DemoState): Promise<void> {
  state.attempts = state.attempts.slice(0, 2_000);
  state.documents = state.documents.slice(0, 200);
  state.assignments = state.assignments.slice(0, 500);
  memoryStore.__skillpathDemoState = state;
  try {
    await mkdir(path.dirname(statePath), { recursive: true });
    const temporaryPath = `${statePath}.${randomUUID()}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    await rename(temporaryPath, statePath);
  } catch {
    // Read-only filesystem (serverless): in-memory state above is the store.
  }
}
/**
 * Neon-backed teacher/student records. Demo identities (and every request
 * while Neon is unconfigured) use the local demo store above and never
 * write database rows. Every SQL query is scoped by the verified session
 * user id with bound parameters; the predicates below replace the old
 * row-level security policies:
 * - teachers read/write only rows they own (owner_id = session user),
 * - students read published quiz sets inside their availability window,
 *   untargeted or targeted at a class they belong to (demo students:
 *   published untargeted only),
 * - attempts are readable by their learner or the quiz owner,
 * - answer keys are selected only on the teacher path and the server-side
 *   grading path, never on a student-facing read.
 */

const DEMO_TEACHER_ID = "demo-teacher";

export class OwnershipError extends Error {
  readonly code = "OWNERSHIP_CONFLICT";
  constructor(message = "That record belongs to another teacher.") {
    super(message);
    this.name = "OwnershipError";
  }
}

function isDemoOwner(ownerId?: string): boolean {
  return ownerId === DEMO_TEACHER_ID || (ownerId !== undefined && isDemoTeacherId(ownerId));
}

function useDatabase(ownerId?: string): boolean {
  return isNeonConfigured() && !isDemoOwner(ownerId);
}

/** Student-facing copy: answer keys and explanations never leave here. */
function stripAnswerKeys(assignment: TeacherQuizSet): TeacherQuizSet {
  return {
    ...assignment,
    questions: assignment.questions.map((question) => ({
      ...question,
      correctAnswer: "",
      explanation: "",
    })),
  };
}

/** Demo assignments visible in this browser: seeded sample + own demo. */
async function visibleDemoAssignments(): Promise<TeacherQuizSet[]> {
  const cookieStore = await cookies();
  const ownDemoTeacherId = verifyIdentityCookie(
    "demo-teacher",
    cookieStore.get("skillpath_demo_teacher_id")?.value,
  );
  const state = await readDemoState();
  const now = new Date().toISOString();
  return state.assignments.filter((assignment) =>
    assignment.status === "published"
    && (!assignment.classIds || assignment.classIds.length === 0)
    && (assignment.ownerId === DEMO_TEACHER_ID || assignment.ownerId === ownDemoTeacherId)
    && (!assignment.availableFrom || assignment.availableFrom <= now)
    && (!assignment.dueAt || assignment.dueAt >= now));
}

/** "$1, $2, ..." placeholders for an IN list starting at `start`. */
function placeholders(count: number, start = 1): string {
  return Array.from({ length: count }, (_, index) => `$${start + index}`).join(", ");
}

export async function saveDocument(document: TeacherDocument): Promise<void> {
  if (!useDatabase(document.ownerId)) {
    const state = await readDemoState();
    const existing = state.documents.find((item) => item.id === document.id);
    if (existing && existing.ownerId !== document.ownerId) throw new OwnershipError();
    state.documents = [document, ...state.documents.filter((item) => item.id !== document.id)];
    await writeDemoState(state);
    return;
  }
  const savedDocument = await dbQuery<{ id: unknown }>(
    `insert into public.teacher_documents (id, owner_id, name, mime_type, status, failure_reason, created_at)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (id) do update
       set name = excluded.name, mime_type = excluded.mime_type,
           status = excluded.status, failure_reason = excluded.failure_reason
     where public.teacher_documents.owner_id = excluded.owner_id
     returning id`,
    [document.id, document.ownerId, document.name, document.mimeType, document.status, document.failureReason ?? null, document.createdAt],
  );
  // No row back means the id belongs to another teacher: stop before
  // any chunk can be written into (or deleted from) their document.
  if (!savedDocument?.[0]) throw new OwnershipError();
  if (document.chunks.length === 0) {
    // A re-save with no chunks (failed/empty extraction) must not leave
    // the previous chunks retrievable.
    await dbQuery(
      "delete from public.teacher_document_chunks where document_id = $1 and owner_id = $2",
      [document.id, document.ownerId],
    );
    return;
  }
  const values = document.chunks
    .map((_, index) => {
      const base = index * 8;
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}::jsonb, $${base + 8})`;
    })
    .join(", ");
  const params: unknown[] = [];
  for (const chunk of document.chunks) {
    params.push(chunk.chunkId, document.id, document.ownerId, chunk.content, chunk.page, chunk.topic, JSON.stringify(chunk.concepts), document.createdAt);
  }
  const savedChunks = await dbQuery<{ id: unknown }>(
    `insert into public.teacher_document_chunks
       (id, document_id, owner_id, content, page_number, topic, concepts, created_at)
     values ${values}
     on conflict (id) do update
       set document_id = excluded.document_id, content = excluded.content,
           page_number = excluded.page_number,
           topic = excluded.topic, concepts = excluded.concepts
     where public.teacher_document_chunks.owner_id = excluded.owner_id
     returning id`,
    params,
  );
  if ((savedChunks ?? []).length !== document.chunks.length) {
    throw new OwnershipError("Some document chunks belong to another teacher.");
  }
  // Removed chunks are deleted, not left behind for retrieval.
  const chunkIds = document.chunks.map((chunk) => chunk.chunkId);
  await dbQuery(
    `delete from public.teacher_document_chunks
     where document_id = $1 and owner_id = $2
       and id not in (${placeholders(chunkIds.length, 3)})`,
    [document.id, document.ownerId, ...chunkIds],
  );
}

function rowToQuestion(row: Record<string, unknown>): GeneratedQuestion {
  return {
    id: String(row.id),
    type: row.question_type === "short-answer" ? "short-answer" : "mcq",
    prompt: String(row.prompt),
    options: Array.isArray(row.options) ? row.options.map(String) : undefined,
    correctAnswer: String(row.correct_answer ?? ""),
    explanation: String(row.explanation),
    subject: String(row.subject),
    topic: String(row.topic),
    conceptId: typeof row.concept_id === "string" ? row.concept_id : null,
    difficulty: row.difficulty as GeneratedQuestion["difficulty"],
    source: {
      documentId: String(row.source_document_id),
      documentName: String(row.source_document_name ?? "Teacher document"),
      page: typeof row.source_page === "number" ? row.source_page : null,
      excerpt: String(row.source_excerpt),
    },
    generationStatus: row.generation_status === "needs-review" ? "needs-review" : "grounded",
    reviewStatus: row.review_status === "published" ? "published" : row.review_status === "reviewed" ? "reviewed" : "draft",
  };
}

function parseVisualExplanation(value: unknown): TeacherQuizSet["visualExplanation"] {
  const parsed = visualExplanationSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function rowToQuizSet(
  record: Record<string, unknown>,
  questions: GeneratedQuestion[],
  classIds: string[],
): TeacherQuizSet {
  return {
    id: String(record.id),
    topicId: String(record.topic_id ?? record.id),
    ownerId: String(record.owner_id),
    title: String(record.title),
    subject: String(record.subject),
    topic: String(record.topic),
    instructions: String(record.instructions ?? ""),
    status: record.status as TeacherQuizSet["status"],
    learningStage: record.learning_stage === "practice" ? "practice" : "diagnostic",
    createdAt: toIsoTimestamp(record.created_at) ?? "",
    visualExplanation: parseVisualExplanation(record.visual_explanation),
    publishedAt: toIsoTimestamp(record.published_at),
    availableFrom: toIsoTimestamp(record.available_from),
    dueAt: toIsoTimestamp(record.due_at),
    classIds,
    questions,
  };
}

const QUIZ_SET_COLUMNS = "id, topic_id, owner_id, title, subject, topic, instructions, status, learning_stage, available_from, due_at, published_at, visual_explanation, created_at";

export async function saveAssignment(assignment: TeacherQuizSet): Promise<"database" | "demo"> {
  if (useDatabase(assignment.ownerId)) {
    // Fail closed before any write: targeting a class the teacher does
    // not own, or reusing another teacher's assignment/question ids,
    // aborts the save instead of silently widening or hijacking.
    await assertTeacherOwnsClasses(assignment.classIds ?? [], assignment.ownerId);
    const existingSet = await dbQuery<Record<string, unknown>>(
      "select owner_id from public.quiz_sets where id = $1",
      [assignment.id],
    );
    if (existingSet?.[0] && String(existingSet[0].owner_id) !== assignment.ownerId) {
      throw new Error("Assignment not found.");
    }
    if (assignment.questions.length > 0) {
      const questionIds = assignment.questions.map((question) => question.id);
      const foreign = await dbQuery<Record<string, unknown>>(
        `select id from public.quiz_questions
         where id in (${placeholders(questionIds.length)}) and owner_id <> $${questionIds.length + 1}`,
        [...questionIds, assignment.ownerId],
      );
      if ((foreign ?? []).length > 0) throw new Error("Assignment not found.");
    }
  }
  if (!useDatabase(assignment.ownerId)) {
    if (assignment.classIds && assignment.classIds.length > 0) {
      // Demo has no real classes; targeted demo quizzes fail closed
      // instead of silently becoming visible to everyone.
      throw new Error("Class targeting needs a signed-in teacher account. Demo quizzes cannot be targeted.");
    }
    const state = await readDemoState();
    const existing = state.assignments.find((item) => item.id === assignment.id);
    if (existing && existing.ownerId !== assignment.ownerId) throw new OwnershipError();
    state.assignments = [assignment, ...state.assignments.filter((item) => item.id !== assignment.id)];
    await writeDemoState(state);
    return "demo";
  }
  // Targeting was already validated fail-closed above
  // (assertTeacherOwnsClasses) before any write.
  const classIds = [...new Set(assignment.classIds ?? [])];
  // Save as draft first; the intended status is applied only after
  // questions and class targeting are safely stored, so a targeting
  // failure can never leave a private quiz published to everyone.
  const intendedStatus = assignment.status;
  const savedSet = await dbQuery<{ id: unknown }>(
    `insert into public.quiz_sets
       (id, topic_id, owner_id, title, subject, topic, instructions, status,
        learning_stage, available_from, due_at, published_at, visual_explanation, created_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14)
     on conflict (id) do update
       set topic_id = excluded.topic_id, title = excluded.title,
           subject = excluded.subject, topic = excluded.topic,
           instructions = excluded.instructions, status = excluded.status,
           learning_stage = excluded.learning_stage,
           available_from = excluded.available_from, due_at = excluded.due_at,
           published_at = excluded.published_at,
           visual_explanation = excluded.visual_explanation
     where public.quiz_sets.owner_id = excluded.owner_id
     returning id`,
    [
      assignment.id, assignment.topicId, assignment.ownerId, assignment.title,
      assignment.subject, assignment.topic, assignment.instructions, "draft",
      assignment.learningStage, assignment.availableFrom ?? null, assignment.dueAt ?? null,
      assignment.publishedAt ?? null,
      assignment.visualExplanation ? JSON.stringify(assignment.visualExplanation) : null,
      assignment.createdAt,
    ],
  );
  // No row back means the set id belongs to another teacher: stop
  // before any question or answer can be injected into their set.
  if (!savedSet?.[0]) throw new OwnershipError();
  if (assignment.questions.length > 0) {
    const questionValues = assignment.questions
      .map((_, index) => {
        const cols = Array.from({ length: 18 }, (_, col) => `$${index * 18 + col + 1}${col === 5 ? "::jsonb" : ""}`);
        return `(${cols.join(", ")})`;
      })
      .join(", ");
    const questionParams: unknown[] = [];
    for (const question of assignment.questions) {
      questionParams.push(
        question.id, assignment.id, assignment.ownerId, question.type, question.prompt,
        question.options ? JSON.stringify(question.options) : null,
        question.explanation, question.subject, question.topic, question.conceptId,
        question.difficulty,
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(question.source.documentId) ? question.source.documentId : null,
        question.source.documentName, question.source.page, question.source.excerpt,
        question.generationStatus, question.reviewStatus, new Date().toISOString(),
      );
    }
    const savedQuestions = await dbQuery<{ id: unknown }>(
      `insert into public.quiz_questions
         (id, quiz_set_id, owner_id, question_type, prompt, options, explanation,
          subject, topic, concept_id, difficulty, source_document_id,
          source_document_name, source_page, source_excerpt, generation_status,
          review_status, updated_at)
       values ${questionValues}
       on conflict (id) do update
         set quiz_set_id = excluded.quiz_set_id,
             prompt = excluded.prompt, options = excluded.options,
             explanation = excluded.explanation, subject = excluded.subject,
             topic = excluded.topic, concept_id = excluded.concept_id,
             difficulty = excluded.difficulty,
             source_document_id = excluded.source_document_id,
             source_document_name = excluded.source_document_name,
             source_page = excluded.source_page,
             source_excerpt = excluded.source_excerpt,
             generation_status = excluded.generation_status,
             review_status = excluded.review_status,
             updated_at = excluded.updated_at
       where public.quiz_questions.owner_id = excluded.owner_id
       returning id`,
      questionParams,
    );
    if ((savedQuestions ?? []).length !== assignment.questions.length) {
      throw new OwnershipError("Some questions belong to another teacher.");
    }
    const answerValues = assignment.questions
      .map((_, index) => `(${placeholders(3, index * 3 + 1)})`)
      .join(", ");
    const answerParams: unknown[] = [];
    for (const question of assignment.questions) {
      answerParams.push(question.id, assignment.ownerId, question.correctAnswer);
    }
    const savedAnswers = await dbQuery<{ question_id: unknown }>(
      `insert into public.quiz_question_answers (question_id, owner_id, correct_answer)
       values ${answerValues}
       on conflict (question_id) do update
         set correct_answer = excluded.correct_answer
       where public.quiz_question_answers.owner_id = excluded.owner_id
       returning question_id`,
      answerParams,
    );
    if ((savedAnswers ?? []).length !== assignment.questions.length) {
      throw new OwnershipError("Some answer keys belong to another teacher.");
    }
  }
  // Targeting first, while the set is still draft: a targeting failure
  // propagates and the set stays draft (fail-closed), never published
  // untargeted. Reporting success while the assignment saved untargeted
  // (visible to everyone) is the dangerous outcome.
  await setQuizSetClasses(assignment.id, classIds, assignment.ownerId);
  // Stale cleanup next, still before the intended status is applied, so
  // a cleanup failure also leaves the set draft rather than published
  // with removed questions live.
  // Removed questions (and their answer keys) are deleted so a stale
  // published question never stays live after the teacher removes it.
  const keptIds = assignment.questions.map((question) => question.id);
  if (keptIds.length > 0) {
    await dbQuery(
      `delete from public.quiz_question_answers
       where owner_id = $1 and question_id in (
         select id from public.quiz_questions
         where quiz_set_id = $2 and owner_id = $1
           and id not in (${placeholders(keptIds.length, 3)})
       )`,
      [assignment.ownerId, assignment.id, ...keptIds],
    );
    await dbQuery(
      `delete from public.quiz_questions
       where quiz_set_id = $1 and owner_id = $2
         and id not in (${placeholders(keptIds.length, 3)})`,
      [assignment.id, assignment.ownerId, ...keptIds],
    );
  } else {
    await dbQuery(
      `delete from public.quiz_question_answers
       where owner_id = $1 and question_id in (
         select id from public.quiz_questions where quiz_set_id = $2 and owner_id = $1
       )`,
      [assignment.ownerId, assignment.id],
    );
    await dbQuery(
      "delete from public.quiz_questions where quiz_set_id = $1 and owner_id = $2",
      [assignment.id, assignment.ownerId],
    );
  }
  if (intendedStatus !== "draft") {
    await dbQuery(
      "update public.quiz_sets set status = $1 where id = $2 and owner_id = $3",
      [intendedStatus, assignment.id, assignment.ownerId],
    );
  }
  return "database";
}

export async function listTeacherAssignments(ownerId: string): Promise<TeacherQuizSet[]> {
  if (!useDatabase(ownerId)) {
    return (await readDemoState()).assignments.filter(
      (assignment) => assignment.ownerId === ownerId || assignment.ownerId === DEMO_TEACHER_ID,
    );
  }
  const rows = await dbQuery<Record<string, unknown>>(
    `select ${QUIZ_SET_COLUMNS} from public.quiz_sets
     where owner_id = $1
     order by created_at desc`,
    [ownerId],
  ) ?? [];
  if (rows.length === 0) return [];
  const setIds = rows.map((row) => String(row.id));
  const questionRows = await dbQuery<Record<string, unknown>>(
    `select q.*, a.correct_answer
     from public.quiz_questions q
     left join public.quiz_question_answers a
       on a.question_id = q.id and a.owner_id = $1
     where q.owner_id = $1 and q.quiz_set_id in (${placeholders(setIds.length, 2)})`,
    [ownerId, ...setIds],
  ) ?? [];
  const questionsBySet = new Map<string, GeneratedQuestion[]>();
  for (const row of questionRows) {
    const list = questionsBySet.get(String(row.quiz_set_id)) ?? [];
    list.push(rowToQuestion(row));
    questionsBySet.set(String(row.quiz_set_id), list);
  }
  const classIdsBySet = await getQuizSetClassIdsMap(setIds);
  return rows.map((row) => rowToQuizSet(
    row,
    questionsBySet.get(String(row.id)) ?? [],
    classIdsBySet.get(String(row.id)) ?? [],
  ));
}

export async function listPublishedAssignments(demoMode = false): Promise<TeacherQuizSet[]> {
  if (!isNeonConfigured()) {
    // Demo/no-database: seeded sample + this browser's own demo quizzes,
    // untargeted only, answer keys stripped.
    return (await visibleDemoAssignments()).map(stripAnswerKeys);
  }
  // Demo students read published untargeted assignments only. A signed-in
  // student also reads assignments targeted at a class they belong to.
  let learnerId: string | null = null;
  if (!demoMode) {
    const session = await getStudentSession();
    if (session?.mode === "authenticated") learnerId = session.id;
  }
  const rows = await dbQuery<Record<string, unknown>>(
    `select ${QUIZ_SET_COLUMNS} from public.quiz_sets qs
     where qs.status = 'published'
       and (qs.available_from is null or qs.available_from <= now())
       and (qs.due_at is null or qs.due_at >= now())
       and (
         not exists (select 1 from public.quiz_set_classes qc where qc.quiz_set_id = qs.id)
         or ($1::text is not null and exists (
           select 1 from public.quiz_set_classes qc
           join public.class_members cm on cm.class_id = qc.class_id
           where qc.quiz_set_id = qs.id and cm.learner_id = $1
         ))
       )
     order by qs.created_at desc`,
    [learnerId],
  ) ?? [];
  const demoAssignments = demoMode ? await visibleDemoAssignments() : [];
  if (rows.length === 0) return demoAssignments.map(stripAnswerKeys);
  const setIds = rows.map((row) => String(row.id));
  // Student-safe path: published questions only, answer keys never selected.
  const questionRows = await dbQuery<Record<string, unknown>>(
    `select * from public.quiz_questions
     where review_status = 'published'
       and quiz_set_id in (${placeholders(setIds.length)})`,
    setIds,
  ) ?? [];
  const questionsBySet = new Map<string, GeneratedQuestion[]>();
  for (const row of questionRows) {
    const list = questionsBySet.get(String(row.quiz_set_id)) ?? [];
    list.push(rowToQuestion(row));
    questionsBySet.set(String(row.quiz_set_id), list);
  }
  const classIdsBySet = await getQuizSetClassIdsMap(setIds);
  const databaseAssignments = rows.map((row) => rowToQuizSet(
    row,
    questionsBySet.get(String(row.id)) ?? [],
    classIdsBySet.get(String(row.id)) ?? [],
  ));
  return [...demoAssignments, ...databaseAssignments].map(stripAnswerKeys);
}

export async function getAssignmentForAttempt(assignmentId: string, learnerId: string, demoMode = false): Promise<TeacherQuizSet | null> {
  // listPublishedAssignments applies the full visibility predicate
  // (published + window + class targeting for this learner, untargeted
  // only for demo). Anything not visible there is not attemptable.
  const assignment = (await listPublishedAssignments(demoMode)).find((item) => item.id === assignmentId) ?? null;
  if (!assignment) return null;
  void learnerId;
  if (isDemoOwner(assignment.ownerId)) {
    // Demo grading path (server-only): keys come from the demo store and
    // stay on the server; callers return scores, not keys.
    const state = await readDemoState();
    return state.assignments.find((item) => item.id === assignmentId) ?? null;
  }
  if (!isNeonConfigured()) return assignment;
  // Grading path (server-only): published questions with their answer keys.
  // The keys stay on the server; callers grade and return scores, not keys.
  const rows = await dbQuery<Record<string, unknown>>(
    `select q.*, a.correct_answer
     from public.quiz_questions q
     left join public.quiz_question_answers a on a.question_id = q.id
     where q.quiz_set_id = $1 and q.review_status = 'published'`,
    [assignmentId],
  ) ?? [];
  return { ...assignment, questions: rows.map((row) => rowToQuestion(row)) };
}

export async function saveAttempt(attempt: AttemptRecord, demoMode = false): Promise<{ saved: boolean; attempt: AttemptRecord }> {
  if (demoMode || !isNeonConfigured()) {
    const state = await readDemoState();
    const duplicate = state.attempts.find((item) => item.id === attempt.id);
    if (duplicate) {
      if (duplicate.learnerId !== attempt.learnerId || duplicate.assignmentId !== attempt.assignmentId) {
        throw new Error("This submission key was already used for a different attempt.");
      }
      return { saved: false, attempt: duplicate };
    }
    state.attempts.unshift(attempt);
    await writeDemoState(state);
    return { saved: true, attempt };
  }
  // Insert only when the quiz set is published and visible to this learner
  // (untargeted, or targeted at a class they belong to).
  const inserted = await dbQuery<{ id: unknown }>(
    `insert into public.quiz_attempts
       (id, quiz_set_id, learner_id, learning_stage, submitted_at, score, total)
     select $1, $2, $3, $4, $5, $6, $7
     where exists (
       select 1 from public.quiz_sets qs
       where qs.id = $2 and qs.status = 'published'
         and (
           not exists (select 1 from public.quiz_set_classes qc where qc.quiz_set_id = qs.id)
           or exists (
             select 1 from public.quiz_set_classes qc
             join public.class_members cm on cm.class_id = qc.class_id
             where qc.quiz_set_id = qs.id and cm.learner_id = $3
           )
         )
     )
     on conflict (id) do nothing
     returning id`,
    [attempt.id, attempt.assignmentId, attempt.learnerId, attempt.learningStage ?? "diagnostic", attempt.submittedAt, attempt.score, attempt.total],
  );
  if (!inserted?.[0]) {
    const existing = await dbQuery<{ id: unknown }>(
      "select id from public.quiz_attempts where id = $1 and learner_id = $2",
      [attempt.id, attempt.learnerId],
    );
    if (existing?.[0]) return { saved: false, attempt };
    throw new Error("This assignment is not available for your account.");
  }
  if (attempt.responses.length > 0) {
    const values = attempt.responses
      .map((_, index) => `(${placeholders(7, index * 7 + 1)})`)
      .join(", ");
    const params: unknown[] = [];
    for (const response of attempt.responses) {
      params.push(attempt.id, response.questionId, response.response, response.correct, response.topic, response.difficulty, response.conceptId);
    }
    await dbQuery(
      `insert into public.quiz_responses
         (attempt_id, question_id, response, is_correct, topic, difficulty, concept_id)
       values ${values}
       on conflict (attempt_id, question_id) do update
         set response = excluded.response, is_correct = excluded.is_correct,
             topic = excluded.topic, difficulty = excluded.difficulty,
             concept_id = excluded.concept_id`,
      params,
    );
  }
  return { saved: true, attempt };
}

export async function listTeacherLearningRecords(ownerId: string): Promise<Array<{ student: { id: string; email: string; createdAt: string; lastActivityAt: string }; attempts: AttemptRecord[]; events: StudentLearningEvent[] }>> {
  const profiles = await listDemoStudentProfiles();
  if (!useDatabase(ownerId)) {
    const state = await readDemoState();
    const assignments = state.assignments.filter(
      (assignment) => assignment.ownerId === ownerId || assignment.ownerId === DEMO_TEACHER_ID,
    );
    const assignmentIds = new Set(assignments.map((assignment) => assignment.id));
    const events = await listDemoStudentEvents();
    return profiles.flatMap((profile) => {
      const attempts = state.attempts.filter((attempt) => attempt.learnerId === profile.id && assignmentIds.has(attempt.assignmentId));
      const studentEvents = events.filter((event) => event.learnerId === profile.id && event.assignmentId !== undefined && assignmentIds.has(event.assignmentId));
      if (attempts.length === 0 && studentEvents.length === 0) return [];
      const lastActivityAt = [profile.lastActivityAt, attempts[0]?.submittedAt ?? "", studentEvents[0]?.occurredAt ?? ""].sort().at(-1) ?? profile.lastActivityAt;
      return [{ student: { ...profile, lastActivityAt }, attempts: attempts.map((attempt) => ({ ...attempt, learningStage: attempt.learningStage ?? "diagnostic" as const })).sort((left, right) => right.submittedAt.localeCompare(left.submittedAt)), events: studentEvents }];
    });
  }

  const quizRows = await dbQuery<{ id: unknown }>(
    "select id from public.quiz_sets where owner_id = $1",
    [ownerId],
  ) ?? [];
  const quizIds = quizRows.map((row) => String(row.id));
  if (quizIds.length === 0) return [];
  const attemptRows = await dbQuery<Record<string, unknown>>(
    `select * from public.quiz_attempts
     where quiz_set_id in (${placeholders(quizIds.length)})
     order by submitted_at desc
     limit 2000`,
    quizIds,
  ) ?? [];
  const eventRows = await dbQuery<Record<string, unknown>>(
    `select * from public.student_learning_events
     where quiz_set_id in (${placeholders(quizIds.length)})
     order by occurred_at desc
     limit 2000`,
    quizIds,
  ) ?? [];
  const learnerIds = [...new Set([...attemptRows.map((row) => String(row.learner_id)), ...eventRows.map((row) => String(row.learner_id))])];
  const attemptIds = attemptRows.map((row) => String(row.id));
  const responseRows = attemptIds.length
    ? await dbQuery<Record<string, unknown>>(
      `select * from public.quiz_responses where attempt_id in (${placeholders(attemptIds.length)})`,
      attemptIds,
    ) ?? []
    : [];
  const profileRows = learnerIds.length
    ? await dbQuery<Record<string, unknown>>(
      `select id, email, created_at, last_activity_at from public.student_profiles
       where id in (${placeholders(learnerIds.length)})`,
      learnerIds,
    ) ?? []
    : [];
  const responsesByAttempt = new Map<string, AttemptRecord["responses"]>();
  for (const row of responseRows) {
    const attemptId = String(row.attempt_id);
    const response = { questionId: String(row.question_id), response: String(row.response), correct: Boolean(row.is_correct), topic: String(row.topic), difficulty: String(row.difficulty), conceptId: typeof row.concept_id === "string" ? row.concept_id : null };
    responsesByAttempt.set(attemptId, [...(responsesByAttempt.get(attemptId) ?? []), response]);
  }
  const attempts: AttemptRecord[] = attemptRows.map((row) => ({
    id: String(row.id), assignmentId: String(row.quiz_set_id), learnerId: String(row.learner_id), submittedAt: toIsoTimestamp(row.submitted_at) ?? "",
    score: Number(row.score), total: Number(row.total), learningStage: row.learning_stage === "practice" ? "practice" as const : "diagnostic" as const,
    responses: responsesByAttempt.get(String(row.id)) ?? [],
  }));
  const profileById = new Map(profileRows.map((row) => [String(row.id), { id: String(row.id), email: String(row.email), createdAt: toIsoTimestamp(row.created_at) ?? "", lastActivityAt: toIsoTimestamp(row.last_activity_at) ?? "" }]));
  const events: StudentLearningEvent[] = eventRows.map((row) => ({
    id: String(row.id), learnerId: String(row.learner_id), assignmentId: row.quiz_set_id ? String(row.quiz_set_id) : "", topicId: row.topic_id ? String(row.topic_id) : "",
    type: row.event_type as StudentLearningEvent["type"], conceptId: typeof row.concept_id === "string" ? row.concept_id : undefined,
    occurredAt: toIsoTimestamp(row.occurred_at) ?? "", metadata: row.metadata as StudentLearningEvent["metadata"],
  }));
  const records: Array<{ student: { id: string; email: string; createdAt: string; lastActivityAt: string }; attempts: AttemptRecord[]; events: StudentLearningEvent[] }> = learnerIds.map((learnerId) => {
    const studentAttempts = attempts.filter((attempt) => attempt.learnerId === learnerId);
    const studentEvents = events.filter((event) => event.learnerId === learnerId);
    const profile = profileById.get(learnerId) ?? { id: learnerId, email: "Student account", createdAt: "", lastActivityAt: "" };
    const lastActivityAt = [profile.lastActivityAt, studentAttempts[0]?.submittedAt ?? "", studentEvents[0]?.occurredAt ?? ""].sort().at(-1) ?? profile.lastActivityAt;
    return { student: { ...profile, lastActivityAt }, attempts: studentAttempts, events: studentEvents };
  }).filter((record) => record.attempts.length > 0 || record.events.length > 0);

  if (process.env.NODE_ENV !== "production" && process.env.STUDENT_DEMO_MODE === "true") {
    const local = await readDemoState();
    const profilesById = new Map(profiles.map((profile) => [profile.id, profile]));
    const localAttempts = local.attempts.filter((attempt) => quizIds.includes(attempt.assignmentId));
    const localEvents = (await listDemoStudentEvents()).filter((event) => event.assignmentId !== undefined && quizIds.includes(event.assignmentId));
    const localStudentIds = new Set([...localAttempts.map((attempt) => attempt.learnerId), ...localEvents.map((event) => event.learnerId)]);
    for (const learnerId of localStudentIds) {
      const student = profilesById.get(learnerId);
      if (!student) continue;
      records.push({
        student,
        attempts: localAttempts.filter((attempt) => attempt.learnerId === learnerId).map((attempt) => ({ ...attempt, learningStage: attempt.learningStage ?? "diagnostic" })),
        events: localEvents.filter((event) => event.learnerId === learnerId),
      });
    }
  }
  return records;
}

function rowToAttempt(row: Record<string, unknown>, responses: Array<Record<string, unknown>>): AttemptRecord {
  return {
    id: String(row.id),
    assignmentId: String(row.quiz_set_id),
    learnerId: String(row.learner_id),
    submittedAt: toIsoTimestamp(row.submitted_at) ?? "",
    score: Number(row.score),
    total: Number(row.total),
    learningStage: row.learning_stage === "practice" ? "practice" : "diagnostic",
    responses: responses.map((response) => ({
      questionId: String(response.question_id),
      response: String(response.response),
      correct: Boolean(response.is_correct),
      topic: String(response.topic),
      difficulty: String(response.difficulty),
      conceptId: typeof response.concept_id === "string" ? response.concept_id : null,
    })),
  };
}

export async function listLearnerAttempts(learnerId: string, demoMode = false): Promise<AttemptRecord[]> {
  if (demoMode || !isNeonConfigured()) return (await readDemoState()).attempts.filter((attempt) => attempt.learnerId === learnerId).sort((left, right) => right.submittedAt.localeCompare(left.submittedAt));
  const attemptRows = await dbQuery<Record<string, unknown>>(
    `select * from public.quiz_attempts
     where learner_id = $1
     order by submitted_at desc
     limit 500`,
    [learnerId],
  ) ?? [];
  const attemptIds = attemptRows.map((attempt) => String(attempt.id));
  const responseRows = attemptIds.length > 0
    ? await dbQuery<Record<string, unknown>>(
      `select * from public.quiz_responses where attempt_id in (${placeholders(attemptIds.length)})`,
      attemptIds,
    ) ?? []
    : [];
  const responsesByAttempt = new Map<string, Array<Record<string, unknown>>>();
  for (const response of responseRows) {
    const attemptId = String(response.attempt_id);
    responsesByAttempt.set(attemptId, [...(responsesByAttempt.get(attemptId) ?? []), response]);
  }
  return attemptRows.map((attempt) => rowToAttempt(attempt, responsesByAttempt.get(String(attempt.id)) ?? []));
}

export type { AttemptRecord };
