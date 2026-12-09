import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/auth/authorization";

export interface AuthenticatedUser {
  id: string;
  email: string;
  /** Role chosen at sign-up and stored in the user's auth metadata. Null for
   * accounts created outside the app, which default to the student workspace. */
  role: AppRole | null;
}

/** Reads the role from Supabase auth metadata. Anything else is not a role. */
export function parseAppRole(value: unknown): AppRole | null {
  return value === "student" || value === "teacher" ? value : null;
}

/**
 * The signed-in Supabase user, if any. Returns null when Supabase is not
 * configured or no session exists — callers fall back to demo sessions.
 * The session cookie is refreshed by middleware; this only reads it.
 */
export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return {
    id: data.user.id,
    email: data.user.email ?? "",
    role: parseAppRole(data.user.user_metadata?.role),
  };
}
