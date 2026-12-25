export type AppRole = "student" | "teacher";

/** Reads a role value. Anything else is not a role. */
export function parseAppRole(value: unknown): AppRole | null {
  return value === "student" || value === "teacher" ? value : null;
}

/**
 * Role authority: the granted role lives on the account's student_profiles
 * row in Neon and is read per session (see src/lib/auth/session.ts). The
 * app only ever writes role = "student" (plus requested_role for a teacher
 * signup); granting "teacher" is an admin SQL update documented in
 * docs/SETUP.md, so a self-asserted teacher request is never trusted.
 * Until that grant runs, teacher signups land in the student workspace
 * with a pending message, never the teacher one. Demo sessions do not
 * pass through here and are unaffected.
 */
export function resolveProfileRole(profile: {
  role?: unknown;
  requested_role?: unknown;
} | null | undefined): AppRole {
  return parseAppRole(profile?.role) ?? "student";
}
