import { dbQuery, isNeonConfigured, toIsoTimestamp } from "@/lib/neon/server";
import { getTeacherSession } from "@/lib/auth/teacher-session";
import { getStudentSession } from "@/lib/auth/student-session";

/**
 * Class and roster helpers. Classes live only in Neon (members are Neon
 * Auth user ids) — there is no local-file fallback, so every function
 * returns null when Neon is not configured and callers answer 503.
 * Demo sessions never read or write class rows.
 *
 * Every query is scoped by the verified session user id with bound
 * parameters; these predicates replace the old row-level security
 * policies (teacher owns class, member reads own classes, only the
 * assignment owner retargets it to their own classes).
 * Member emails are NOT stored on class_members — they are read from
 * public.student_profiles (id = Neon Auth user id).
 */

export interface ClassRow {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
  createdAt: string;
}

export interface ClassMemberRow {
  classId: string;
  learnerId: string;
  learnerEmail: string | null;
  joinedAt: string;
}

const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Cryptographically secure [0, 1) source for invite codes. */
function secureRandom(): number {
  const values = new Uint32Array(1);
  globalThis.crypto.getRandomValues(values);
  return values[0] / 2 ** 32;
}

/**
 * 12 readable characters (no 0/O/1/I), e.g. "K7Q2-M9XD-4F8H" — about
 * 60 bits instead of the old 8-character ~40 bits, so guessing a code
 * is impractical even without the join rate limit.
 */
export function generateInviteCode(random: () => number = secureRandom): string {
  const pick = () => INVITE_CODE_ALPHABET[Math.min(INVITE_CODE_ALPHABET.length - 1, Math.floor(random() * INVITE_CODE_ALPHABET.length))];
  const raw = Array.from({ length: 12 }, pick).join("");
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
}

export function isInviteCode(value: string): boolean {
  // Legacy 8-character codes already shared with students keep working.
  return /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4})?$/.test(value);
}

function toClassRow(row: Record<string, unknown>): ClassRow {
  return {
    id: String(row.id),
    name: String(row.name),
    inviteCode: String(row.invite_code),
    ownerId: String(row.owner_id),
    createdAt: toIsoTimestamp(row.created_at) ?? "",
  };
}

const CLASS_COLUMNS = "id, name, invite_code, owner_id, created_at";

/** The signed-in teacher's classes, newest first. Null when Neon is down. */
export async function listTeacherClasses(): Promise<ClassRow[] | null> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") return null;
  if (!isNeonConfigured()) return null;
  const rows = await dbQuery<Record<string, unknown>>(
    `select ${CLASS_COLUMNS} from public.classes
     where owner_id = $1
     order by created_at desc`,
    [session.id],
  );
  return (rows ?? []).map(toClassRow);
}

/** Creates a class owned by the signed-in teacher. */
export async function createClass(name: string): Promise<ClassRow | null> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") return null;
  if (!isNeonConfigured()) return null;
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) throw new TypeError("Class name must be 1-80 characters.");
  // Retry on the rare invite-code collision (unique index on invite_code).
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const rows = await dbQuery<Record<string, unknown>>(
        `insert into public.classes (name, invite_code, owner_id)
         values ($1, $2, $3)
         returning ${CLASS_COLUMNS}`,
        [trimmed, generateInviteCode(), session.id],
      );
      if (rows?.[0]) return toClassRow(rows[0]);
      throw new Error("Could not create class: unknown error");
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (!/duplicate|unique/i.test(message)) {
        throw new Error(`Could not create class: ${message || "unknown error"}`);
      }
    }
  }
  throw new Error("Could not create class: invite code collision, try again.");
}

export interface StudentClassRow {
  id: string;
  name: string;
  createdAt: string;
}

/**
 * The signed-in student's classes, newest first. Null when Neon is down.
 * Invite code and owner id are deliberately NOT returned to members:
 * a member must not be able to re-share the join code or learn the
 * teacher's account id from the class list.
 */
export async function listStudentClasses(): Promise<StudentClassRow[] | null> {
  const session = await getStudentSession();
  if (!session || session.mode !== "authenticated") return null;
  if (!isNeonConfigured()) return null;
  const rows = await dbQuery<Record<string, unknown>>(
    `select c.id, c.name, c.created_at
     from public.class_members cm
     join public.classes c on c.id = cm.class_id
     where cm.learner_id = $1
     order by cm.joined_at desc`,
    [session.id],
  );
  return (rows ?? []).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    createdAt: toIsoTimestamp(row.created_at) ?? "",
  }));
}

export class ClassJoinError extends Error {
  readonly code: "INVALID_INVITE_CODE" | "CLASS_NOT_FOUND" | "CLASSES_UNAVAILABLE" | "AUTHENTICATION_REQUIRED";
  constructor(code: ClassJoinError["code"], message: string) {
    super(message);
    this.name = "ClassJoinError";
    this.code = code;
  }
}

/** Joins the signed-in student to the class with this invite code. */
export async function joinClassByInviteCode(inviteCode: string): Promise<StudentClassRow> {
  const session = await getStudentSession();
  if (!session || session.mode !== "authenticated") {
    throw new ClassJoinError("AUTHENTICATION_REQUIRED", "Sign in to join a class.");
  }
  const code = inviteCode.trim().toUpperCase();
  if (!isInviteCode(code)) {
    throw new ClassJoinError("INVALID_INVITE_CODE", "Enter the invite code exactly as shown, e.g. K7Q2-M9XD-4F8H.");
  }
  if (!isNeonConfigured()) {
    throw new ClassJoinError("CLASSES_UNAVAILABLE", "Classes are not available right now. Try again later.");
  }
  const rows = await dbQuery<Record<string, unknown>>(
    `select ${CLASS_COLUMNS} from public.classes where invite_code = $1`,
    [code],
  );
  const classRow = rows?.[0];
  if (!classRow) {
    throw new ClassJoinError("CLASS_NOT_FOUND", "No class uses that invite code. Check it and try again.");
  }
  await dbQuery(
    `insert into public.class_members (class_id, learner_id)
     values ($1, $2)
     on conflict (class_id, learner_id) do nothing`,
    [String(classRow.id), session.id],
  );
  return {
    id: String(classRow.id),
    name: String(classRow.name),
    createdAt: toIsoTimestamp(classRow.created_at) ?? "",
  };
}

/**
 * Members of a class the signed-in teacher owns. Null only when Neon is
 * unconfigured; a class the teacher does not own throws CLASS_NOT_FOUND
 * so routes never misreport it as a database outage.
 */
export async function listClassMembers(classId: string): Promise<ClassMemberRow[] | null> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") return null;
  if (!isNeonConfigured()) return null;
  const owned = await dbQuery<Record<string, unknown>>(
    "select id from public.classes where id = $1 and owner_id = $2",
    [classId, session.id],
  );
  if (!owned?.[0]) throw new ClassJoinError("CLASS_NOT_FOUND", "That class was not found.");
  const rows = await dbQuery<Record<string, unknown>>(
    `select cm.class_id, cm.learner_id, cm.joined_at, profile.email as learner_email
     from public.class_members cm
     left join public.student_profiles profile on profile.id = cm.learner_id
     where cm.class_id = $1
     order by cm.joined_at asc`,
    [classId],
  );
  return (rows ?? []).map((row) => ({
    classId: String(row.class_id),
    learnerId: String(row.learner_id),
    learnerEmail: typeof row.learner_email === "string" ? row.learner_email : null,
    joinedAt: toIsoTimestamp(row.joined_at) ?? "",
  }));
}

export class ClassTargetingError extends Error {
  readonly code = "CLASS_TARGETING_INVALID";
  constructor(message: string) {
    super(message);
    this.name = "ClassTargetingError";
  }
}

/**
 * Validates that every class id belongs to the teacher. Throws instead
 * of silently dropping unknown/foreign ids: silently filtering turned a
 * targeted (private) assignment into a public one. ownerIdOverride is a
 * trusted internal owner id (server-store, taken from the authenticated
 * teacher session at the route), never client input; without it the
 * signed-in teacher's session is used.
 */
export async function assertTeacherOwnsClasses(
  classIds: string[],
  ownerIdOverride?: string,
): Promise<void> {
  const targets = [...new Set(classIds)];
  if (targets.length === 0) return;
  const session = ownerIdOverride ? null : await getTeacherSession();
  const ownerId = ownerIdOverride ?? (session?.mode === "authenticated" ? session.id : null);
  if (!ownerId) throw new Error("Sign in as a teacher first.");
  if (!isNeonConfigured()) throw new Error("Classes need Neon. Configure it first.");
  const placeholders = targets.map((_, index) => `$${index + 2}`).join(", ");
  const rows = await dbQuery<Record<string, unknown>>(
    `select id from public.classes where owner_id = $1 and id in (${placeholders})`,
    [ownerId, ...targets],
  );
  if ((rows ?? []).length !== targets.length) {
    throw new ClassTargetingError(
      "One or more selected classes do not belong to this teacher. Nothing was changed.",
    );
  }
}

/**
 * Replaces the classes an assignment is assigned to (empty = everyone,
 * only when the caller explicitly passes an empty list). Fail-closed:
 * any class id that is not the teacher's own class aborts the whole
 * retarget before any write — invalid ids are never silently dropped,
 * because dropping them could widen a private quiz to everyone. The
 * stale-row delete + insert (including owner_id, matching the composite
 * owner FKs) runs as one statement over disjoint row sets, so a failure
 * cannot leave the assignment untargeted (public) halfway, and the
 * saved row count is verified before returning.
 */
export async function setQuizSetClasses(
  quizSetId: string,
  classIds: string[],
  ownerIdOverride?: string,
): Promise<void> {
  const session = await getTeacherSession();
  const ownerId = ownerIdOverride ?? (session?.mode === "authenticated" ? session.id : null);
  if (!ownerId) throw new Error("Sign in as a teacher first.");
  if (!isNeonConfigured()) throw new Error("Classes need Neon. Configure it first.");
  const targets = [...new Set(classIds)];
  // Fail closed BEFORE any write: an invalid/foreign class id aborts the
  // whole retarget, leaving the previous targeting untouched instead of
  // silently widening the audience to everyone.
  await assertTeacherOwnsClasses(targets, ownerId);
  const owned = await dbQuery<Record<string, unknown>>(
    "select id from public.quiz_sets where id = $1 and owner_id = $2",
    [quizSetId, ownerId],
  );
  if (!owned?.[0]) throw new ClassTargetingError("Assignment not found for this teacher.");
  if (targets.length === 0) {
    await dbQuery(
      `delete from public.quiz_set_classes qc
       using public.quiz_sets qs
       where qc.quiz_set_id = qs.id and qs.id = $1 and qs.owner_id = $2`,
      [quizSetId, ownerId],
    );
    return;
  }
  const values = targets.map((_, index) => `($1::uuid, $${index + 3}::uuid, $2::text)`).join(", ");
  const keepPlaceholders = targets.map((_, index) => `$${index + 3}`).join(", ");
  await dbQuery(
    `with removed as (
       delete from public.quiz_set_classes
       where quiz_set_id = $1 and class_id not in (${keepPlaceholders})
       returning class_id
     )
     insert into public.quiz_set_classes (quiz_set_id, class_id, owner_id)
     select v.quiz_set_id, v.class_id, v.owner_id
     from (values ${values}) as v(quiz_set_id, class_id, owner_id)
     join public.quiz_sets qs on qs.id = v.quiz_set_id and qs.owner_id = v.owner_id
     join public.classes c on c.id = v.class_id and c.owner_id = v.owner_id
     on conflict (quiz_set_id, class_id) do nothing`,
    [quizSetId, ownerId, ...targets],
  );
  const saved = await dbQuery<Record<string, unknown>>(
    "select class_id from public.quiz_set_classes where quiz_set_id = $1",
    [quizSetId],
  );
  if ((saved ?? []).length !== targets.length) {
    throw new ClassTargetingError("Class targeting could not be saved completely.");
  }
}

/**
 * Class ids for many assignments in one query (empty list = published to
 * everyone). Replaces the old one-query-per-assignment lookup.
 */
export async function getQuizSetClassIdsMap(quizSetIds: string[]): Promise<Map<string, string[]>> {
  const byQuizSet = new Map<string, string[]>(quizSetIds.map((id) => [id, []]));
  if (quizSetIds.length === 0 || !isNeonConfigured()) return byQuizSet;
  const placeholders = quizSetIds.map((_, index) => `$${index + 1}`).join(", ");
  const rows = await dbQuery<Record<string, unknown>>(
    `select quiz_set_id, class_id from public.quiz_set_classes
     where quiz_set_id in (${placeholders})`,
    quizSetIds,
  );
  for (const row of rows ?? []) {
    const list = byQuizSet.get(String(row.quiz_set_id));
    if (list) list.push(String(row.class_id));
  }
  return byQuizSet;
}

/** Class ids an assignment is assigned to (empty = published to everyone). */
export async function getQuizSetClassIds(quizSetId: string): Promise<string[]> {
  const byQuizSet = await getQuizSetClassIdsMap([quizSetId]);
  return byQuizSet.get(quizSetId) ?? [];
}
