import { dbQuery, isNeonConfigured } from "@/lib/neon/server";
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

/** 8 readable characters (no 0/O/1/I), e.g. "K7Q2-M9XD". */
export function generateInviteCode(random: () => number = secureRandom): string {
  const pick = () => INVITE_CODE_ALPHABET[Math.floor(random() * INVITE_CODE_ALPHABET.length)];
  const raw = Array.from({ length: 8 }, pick).join("");
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export function isInviteCode(value: string): boolean {
  return /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(value);
}

function toClassRow(row: Record<string, unknown>): ClassRow {
  return {
    id: String(row.id),
    name: String(row.name),
    inviteCode: String(row.invite_code),
    ownerId: String(row.owner_id),
    createdAt: String(row.created_at),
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

/** The signed-in student's classes, newest first. Null when Neon is down. */
export async function listStudentClasses(): Promise<ClassRow[] | null> {
  const session = await getStudentSession();
  if (!session || session.mode !== "authenticated") return null;
  if (!isNeonConfigured()) return null;
  const rows = await dbQuery<Record<string, unknown>>(
    `select c.id, c.name, c.invite_code, c.owner_id, c.created_at
     from public.class_members cm
     join public.classes c on c.id = cm.class_id
     where cm.learner_id = $1
     order by cm.joined_at desc`,
    [session.id],
  );
  return (rows ?? []).map(toClassRow);
}

/** Joins the signed-in student to the class with this invite code. */
export async function joinClassByInviteCode(inviteCode: string): Promise<ClassRow | null> {
  const session = await getStudentSession();
  if (!session || session.mode !== "authenticated") return null;
  const code = inviteCode.trim().toUpperCase();
  if (!isInviteCode(code)) throw new TypeError("Enter the invite code exactly as shown, e.g. K7Q2-M9XD.");
  if (!isNeonConfigured()) return null;
  const rows = await dbQuery<Record<string, unknown>>(
    `select ${CLASS_COLUMNS} from public.classes where invite_code = $1`,
    [code],
  );
  const classRow = rows?.[0];
  if (!classRow) return null;
  await dbQuery(
    `insert into public.class_members (class_id, learner_id)
     values ($1, $2)
     on conflict (class_id, learner_id) do nothing`,
    [String(classRow.id), session.id],
  );
  return toClassRow(classRow);
}

/** Members of a class the signed-in teacher owns. Null when Neon is down. */
export async function listClassMembers(classId: string): Promise<ClassMemberRow[] | null> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") return null;
  if (!isNeonConfigured()) return null;
  const owned = await dbQuery<Record<string, unknown>>(
    "select id from public.classes where id = $1 and owner_id = $2",
    [classId, session.id],
  );
  if (!owned?.[0]) return null;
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
    joinedAt: String(row.joined_at),
  }));
}

/** Replaces the classes an assignment is assigned to (empty = everyone). */
export async function setQuizSetClasses(quizSetId: string, classIds: string[]): Promise<void> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") throw new Error("Sign in as a teacher first.");
  if (!isNeonConfigured()) throw new Error("Classes need Neon. Configure it first.");
  // Only the assignment's owner may retarget it, and only to their own
  // classes; both checks are predicates on the writes themselves.
  const owned = await dbQuery<Record<string, unknown>>(
    "select id from public.quiz_sets where id = $1 and owner_id = $2",
    [quizSetId, session.id],
  );
  if (!owned?.[0]) throw new Error("Assignment not found.");
  const ownRows = await dbQuery<Record<string, unknown>>(
    "select id from public.classes where owner_id = $1",
    [session.id],
  );
  const ownIds = new Set((ownRows ?? []).map((row) => String(row.id)));
  const targets = [...new Set(classIds)].filter((classId) => ownIds.has(classId));
  await dbQuery("delete from public.quiz_set_classes where quiz_set_id = $1", [quizSetId]);
  if (targets.length === 0) return;
  const values = targets.map((_, index) => `($1, $${index + 2})`).join(", ");
  await dbQuery(
    `insert into public.quiz_set_classes (quiz_set_id, class_id) values ${values}
     on conflict (quiz_set_id, class_id) do nothing`,
    [quizSetId, ...targets],
  );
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
