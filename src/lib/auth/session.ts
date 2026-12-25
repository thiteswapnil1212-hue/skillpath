import { getNeonAuth } from "@/lib/auth/neon-auth";
import { dbQuery } from "@/lib/neon/server";
import { parseAppRole, resolveProfileRole, type AppRole } from "@/lib/auth/authorization";

export { parseAppRole, resolveProfileRole } from "@/lib/auth/authorization";
export type { AppRole } from "@/lib/auth/authorization";

export interface AuthenticatedUser {
  id: string;
  email: string;
  /** Granted role from the account's student_profiles row. "student"
   * until an admin grants "teacher" (see docs/SETUP.md). */
  role: AppRole;
  /** Role asked for at signup, when it differs from the granted role. */
  requestedRole: AppRole | null;
}

interface ProfileRow extends Record<string, unknown> {
  role: unknown;
  requested_role: unknown;
}

/**
 * Makes sure the account has a student_profiles row (role student unless a
 * teacher request is recorded) and returns its role fields. The insert is
 * conflict-safe and never overwrites a granted role.
 */
export async function ensureStudentProfile(
  userId: string,
  email: string,
  requestedRole?: AppRole,
): Promise<{ role: AppRole; requestedRole: AppRole | null }> {
  const rows = await dbQuery<ProfileRow>(
    `insert into public.student_profiles (id, email, role, requested_role)
     values ($1, $2, 'student', $3)
     on conflict (id) do update
       set email = excluded.email,
           requested_role = coalesce(public.student_profiles.requested_role, excluded.requested_role)
     returning role, requested_role`,
    [userId, email, requestedRole ?? null],
  );
  const profile = rows?.[0];
  return {
    role: resolveProfileRole(profile),
    requestedRole: parseAppRole(profile?.requested_role),
  };
}

/**
 * The signed-in Neon Auth user, if any. Returns null when Neon is not
 * configured or no session exists — callers fall back to demo sessions.
 * The role is read from student_profiles on every call, so an admin grant
 * takes effect on the next request without a new sign-in.
 */
export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  const auth = getNeonAuth();
  if (!auth) return null;
  try {
    const { data } = await auth.getSession();
    const user = data?.user;
    if (!user) return null;
    const email = user.email ?? "";
    const { role, requestedRole } = await ensureStudentProfile(user.id, email);
    return { id: user.id, email, role, requestedRole };
  } catch {
    return null;
  }
}
