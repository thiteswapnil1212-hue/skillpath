import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolveAppRole, type AppRole } from "@/lib/auth/authorization";

export { parseAppRole, resolveAppRole } from "@/lib/auth/authorization";

export interface AuthenticatedUser {
  id: string;
  email: string;
  /** Server-granted role (see resolveAppRole). Null when no trusted role is
   * set, which defaults to the student workspace. */
  role: AppRole | null;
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
    role: resolveAppRole(data.user),
  };
}
