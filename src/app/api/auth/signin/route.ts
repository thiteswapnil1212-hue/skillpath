import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseAppRole } from "@/lib/auth/session";
import { getCurrentLearnerId, migrateAnonymousMastery, setLearnerIdCookie } from "@/features/assessments/mastery-store";
import { apiFailure, apiSuccess } from "@/types/api";

const credentialsSchema = z.object({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(1024),
}).strict();

export async function POST(request: Request): Promise<Response> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return Response.json(apiFailure(
      "SUPABASE_NOT_CONFIGURED",
      "Real accounts need Supabase. Use Try demo on the home page for now.",
    ), { status: 503 });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 });
  }
  const parsed = credentialsSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(apiFailure("INVALID_CREDENTIALS", "Enter your email and password."), { status: 400 });
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error || !data.user) {
    return Response.json(apiFailure("INVALID_LOGIN", "Check your email and password and try again."), { status: 401 });
  }

  // First sign-in for this browser: move anonymous progress onto the account,
  // then point the learner cookie at the account so every later save (arena,
  // assessments, code submit) lands on the account too. A failed migration
  // never blocks sign-in; the anonymous row is left for a later retry.
  const anonymousId = await getCurrentLearnerId();
  if (anonymousId && anonymousId !== data.user.id) {
    await migrateAnonymousMastery(anonymousId, data.user.id);
  }
  await setLearnerIdCookie(data.user.id);

  return Response.json(apiSuccess({
    mode: "authenticated" as const,
    role: parseAppRole(data.user.user_metadata?.role),
    email: data.user.email ?? parsed.data.email,
  }));
}
