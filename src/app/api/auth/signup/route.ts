import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolveAppRole } from "@/lib/auth/session";
import { checkRateLimit, rateLimitKey, rateLimitResponse } from "@/lib/rate-limit";
import { getCurrentLearnerId, migrateAnonymousMastery, setLearnerIdCookie } from "@/features/assessments/mastery-store";
import { apiFailure, apiSuccess } from "@/types/api";

const signupSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(1024),
  role: z.enum(["student", "teacher"]),
}).strict();

export async function POST(request: Request): Promise<Response> {
  // Account-creation spam guardrail (per-instance in-memory; see
  // src/lib/rate-limit.ts). Generous for real signups from one network.
  const limit = checkRateLimit(rateLimitKey(request, "auth-signup"), 10, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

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
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(apiFailure(
      "INVALID_SIGNUP",
      "Enter a valid email, a password of at least 8 characters, and choose Student or Teacher.",
    ), { status: 400 });
  }

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    // The chosen role is recorded in user_metadata as a request, not a
    // grant: resolveAppRole only trusts "teacher" from app_metadata, which
    // an admin sets server-side (see src/lib/auth/session.ts).
    options: { data: { role: parsed.data.role } },
  });
  if (error || !data.user) {
    return Response.json(apiFailure("SIGNUP_FAILED", "The account could not be created. Try a different email."), { status: 400 });
  }

  // When email confirmation is on, Supabase returns a user but no session:
  // the account exists, but the learner must confirm first and then sign in.
  if (!data.session) {
    return Response.json(apiSuccess({
      mode: "authenticated" as const,
      role: resolveAppRole(data.user),
      email: data.user.email ?? parsed.data.email,
      needsConfirmation: true,
    }));
  }

  const anonymousId = await getCurrentLearnerId();
  if (anonymousId && anonymousId !== data.user.id) {
    await migrateAnonymousMastery(anonymousId, data.user.id);
  }
  await setLearnerIdCookie(data.user.id);

  return Response.json(apiSuccess({
    mode: "authenticated" as const,
    role: resolveAppRole(data.user),
    email: data.user.email ?? parsed.data.email,
    needsConfirmation: false,
  }));
}
