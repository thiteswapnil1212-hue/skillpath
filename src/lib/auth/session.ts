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
  // Read first: the common path (profile exists) is a plain select, not a
  // write on every auth check. Email is never overwritten from a session
  // read (an empty/stale session email must not clobber the stored one),
  // and an explicit requestedRole updates the earlier request instead of
  // first-write-wins forever.
  const existing = await dbQuery<ProfileRow>(
    "select role, requested_role from public.student_profiles where id = $1",
    [userId],
  );
  if (existing?.[0]) {
    if (requestedRole && existing[0].requested_role !== requestedRole) {
      const updated = await dbQuery<ProfileRow>(
        "update public.student_profiles set requested_role = $2 where id = $1 returning role, requested_role",
        [userId, requestedRole],
      );
      const profile = updated?.[0] ?? existing[0];
      return { role: resolveProfileRole(profile), requestedRole: parseAppRole(profile?.requested_role) };
    }
    return { role: resolveProfileRole(existing[0]), requestedRole: parseAppRole(existing[0].requested_role) };
  }
  const rows = await dbQuery<ProfileRow>(
    `insert into public.student_profiles (id, email, role, requested_role)
     values ($1, $2, 'student', $3)
     on conflict (id) do update
       set requested_role = coalesce(excluded.requested_role, public.student_profiles.requested_role)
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
 * configured or no session exists. Auth/DB failures throw
 * AuthUnavailableError so a signed-in account is never silently
 * downgraded to demo; route handlers surface it as a 503.
 * The role is read from student_profiles on every call, so an admin grant
 * takes effect on the next request without a new sign-in.
 */
export class AuthUnavailableError extends Error {
  readonly code = "AUTH_UNAVAILABLE";
  constructor() {
    super("Sign-in is temporarily unavailable. Try again in a moment.");
    this.name = "AuthUnavailableError";
  }
}

/**
 * An auth/DB failure throws AuthUnavailableError instead of returning
 * null — null means "definitely signed out", and callers must not
 * silently downgrade a real account to a demo session because the auth
 * service hiccuped. Profile reads are select-only (see above), so
 * repeated checks on one page no longer write on every call.
 */
export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  const auth = getNeonAuth();
  if (!auth) return null;
  let user: { id: string; email?: string | null } | null | undefined;
  try {
    const result = await auth.getSession() as { data?: { user?: { id: string; email?: string | null } | null } | null; error?: unknown };
    if (result.error) throw new AuthUnavailableError();
    user = result.data?.user;
  } catch (error) {
    if (error instanceof AuthUnavailableError) throw error;
    throw new AuthUnavailableError();
  }
  if (!user) return null;
  const email = user.email ?? "";
  try {
    const { role, requestedRole } = await ensureStudentProfile(user.id, email);
    return { id: user.id, email, role, requestedRole };
  } catch {
    throw new AuthUnavailableError();
  }
}
