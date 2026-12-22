export type AppRole = "student" | "teacher";

/** Reads a role value. Anything else is not a role. */
export function parseAppRole(value: unknown): AppRole | null {
  return value === "student" || value === "teacher" ? value : null;
}

/**
 * Role authority (F60): `app_metadata` is writable only by the Supabase
 * service role / admin API, so a role stored there is trusted — including
 * "teacher". `user_metadata` is editable by the user themselves, so it is
 * only ever trusted for "student" (the safe default a first signup gets);
 * a self-asserted "teacher" there is ignored. Granting teacher therefore
 * requires an admin step that sets app_metadata.role = "teacher" (Supabase
 * dashboard or service-role update) — see .env.example. Until that step
 * runs, teacher signups land in the student workspace, never the teacher
 * one. Demo sessions do not pass through here and are unaffected.
 */
export function resolveAppRole(user: {
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
}): AppRole | null {
  const granted = parseAppRole(user.app_metadata?.role);
  if (granted) return granted;
  return parseAppRole(user.user_metadata?.role) === "student" ? "student" : null;
}
