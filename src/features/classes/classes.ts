import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { getTeacherSession } from "@/lib/auth/teacher-session";
import { getStudentSession } from "@/lib/auth/student-session";

/**
 * Class and roster helpers. Classes live only in Supabase (members are
 * auth.users ids) — there is no local-file fallback, so every function
 * returns null when Supabase is not configured and callers answer 503.
 *
 * Column names match migration 20261210000000_phase2_classes_analytics.sql:
 * classes.owner_id, class_members.learner_id, quiz_sets.owner_id.
 * Member emails are NOT stored on class_members — they are read from
 * public.student_profiles (id = auth.users id).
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

/** The signed-in teacher's classes, newest first. Null when Supabase is down. */
export async function listTeacherClasses(): Promise<ClassRow[] | null> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("classes")
    .select("id, name, invite_code, owner_id, created_at")
    .eq("owner_id", session.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not list classes: ${error.message}`);
  return (data ?? []).map((row) => toClassRow(row as Record<string, unknown>));
}

/** Creates a class owned by the signed-in teacher. */
export async function createClass(name: string): Promise<ClassRow | null> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") return null;
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) throw new TypeError("Class name must be 1-80 characters.");
  // Retry on the rare invite-code collision (unique index on invite_code).
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data, error } = await admin
      .from("classes")
      .insert({ name: trimmed, invite_code: generateInviteCode(), owner_id: session.id })
      .select("id, name, invite_code, owner_id, created_at")
      .single();
    if (!error && data) return toClassRow(data as Record<string, unknown>);
    if (!error || !/duplicate|unique/i.test(error.message)) {
      throw new Error(`Could not create class: ${error?.message ?? "unknown error"}`);
    }
  }
  throw new Error("Could not create class: invite code collision, try again.");
}

/** The signed-in student's classes, newest first. Null when Supabase is down. */
export async function listStudentClasses(): Promise<ClassRow[] | null> {
  const session = await getStudentSession();
  if (!session || session.mode !== "authenticated") return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("class_members")
    .select("classes(id, name, invite_code, owner_id, created_at)")
    .eq("learner_id", session.id)
    .order("joined_at", { ascending: false });
  if (error) throw new Error(`Could not list your classes: ${error.message}`);
  return (data ?? [])
    .map((row) => {
      // Supabase types the joined relation as an array; at runtime a
      // many-to-one join returns a single object (or null). Accept both.
      const joined: unknown = row.classes;
      const record = Array.isArray(joined) ? joined[0] : joined;
      return record && typeof record === "object" ? (record as Record<string, unknown>) : null;
    })
    .filter((row): row is Record<string, unknown> => row !== null)
    .map(toClassRow);
}

/** Joins the signed-in student to the class with this invite code. */
export async function joinClassByInviteCode(inviteCode: string): Promise<ClassRow | null> {
  const session = await getStudentSession();
  if (!session || session.mode !== "authenticated") return null;
  const code = inviteCode.trim().toUpperCase();
  if (!isInviteCode(code)) throw new TypeError("Enter the invite code exactly as shown, e.g. K7Q2-M9XD.");
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { data: classRow, error: classError } = await admin
    .from("classes")
    .select("id, name, invite_code, owner_id, created_at")
    .eq("invite_code", code)
    .maybeSingle();
  if (classError) throw new Error(`Could not join class: ${classError.message}`);
  if (!classRow) return null;
  const { error } = await admin.from("class_members").upsert(
    { class_id: classRow.id, learner_id: session.id },
    { onConflict: "class_id,learner_id", ignoreDuplicates: true },
  );
  if (error) throw new Error(`Could not join class: ${error.message}`);
  return toClassRow(classRow as Record<string, unknown>);
}

/** Members of a class the signed-in teacher owns. Null when Supabase is down. */
export async function listClassMembers(classId: string): Promise<ClassMemberRow[] | null> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") return null;
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { data: owned, error: ownedError } = await admin
    .from("classes").select("id").eq("id", classId).eq("owner_id", session.id).maybeSingle();
  if (ownedError) throw new Error(`Could not list members: ${ownedError.message}`);
  if (!owned) return null;
  const { data, error } = await admin
    .from("class_members")
    .select("class_id, learner_id, joined_at")
    .eq("class_id", classId)
    .order("joined_at", { ascending: true });
  if (error) throw new Error(`Could not list members: ${error.message}`);
  const rows = (data ?? []) as Record<string, unknown>[];
  // Member emails live in student_profiles (id = auth.users id), not on
  // class_members. Look them up best-effort with the admin client (which
  // bypasses RLS); a missing profile shows as null and the UI falls back
  // to the learner id.
  const emailByLearnerId = new Map<string, string>();
  const learnerIds = [...new Set(rows.map((row) => String(row.learner_id)))];
  if (learnerIds.length > 0) {
    const { data: profiles, error: profileError } = await admin
      .from("student_profiles")
      .select("id, email")
      .in("id", learnerIds);
    if (!profileError) {
      for (const profile of (profiles ?? []) as Record<string, unknown>[]) {
        emailByLearnerId.set(String(profile.id), String(profile.email));
      }
    }
  }
  return rows.map((row) => ({
    classId: String(row.class_id),
    learnerId: String(row.learner_id),
    learnerEmail: emailByLearnerId.get(String(row.learner_id)) ?? null,
    joinedAt: String(row.joined_at),
  }));
}

/** Replaces the classes an assignment is assigned to (empty = everyone). */
export async function setQuizSetClasses(quizSetId: string, classIds: string[]): Promise<void> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") throw new Error("Sign in as a teacher first.");
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Classes need Supabase. Configure it first.");
  // Only the assignment's owner may retarget it.
  const { data: owned, error: ownedError } = await admin
    .from("quiz_sets").select("id").eq("id", quizSetId).eq("owner_id", session.id).maybeSingle();
  if (ownedError) throw new Error(`Could not retarget assignment: ${ownedError.message}`);
  if (!owned) throw new Error("Assignment not found.");
  // Only the teacher's own classes may be targeted.
  const { data: classes, error: classesError } = await admin
    .from("classes").select("id").eq("owner_id", session.id);
  if (classesError) throw new Error(`Could not retarget assignment: ${classesError.message}`);
  const ownIds = new Set((classes ?? []).map((row) => String(row.id)));
  const targets = [...new Set(classIds)].filter((classId) => ownIds.has(classId));
  const { error: deleteError } = await admin.from("quiz_set_classes").delete().eq("quiz_set_id", quizSetId);
  if (deleteError) throw new Error(`Could not retarget assignment: ${deleteError.message}`);
  if (targets.length === 0) return;
  const { error: insertError } = await admin
    .from("quiz_set_classes")
    .insert(targets.map((classId) => ({ quiz_set_id: quizSetId, class_id: classId })));
  if (insertError) throw new Error(`Could not retarget assignment: ${insertError.message}`);
}

/** Class ids an assignment is assigned to (empty = published to everyone). */
export async function getQuizSetClassIds(quizSetId: string): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("quiz_set_classes").select("class_id").eq("quiz_set_id", quizSetId);
  if (error) throw new Error(`Could not read assignment classes: ${error.message}`);
  return (data ?? []).map((row) => String(row.class_id));
}
