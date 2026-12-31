import { z } from "zod";
import { getNeonAuth } from "@/lib/auth/neon-auth";
import { ensureStudentProfile } from "@/lib/auth/session";
import { checkRateLimit, rateLimitKey, rateLimitResponse } from "@/lib/rate-limit";
import { getAnonymousLearnerId, migrateAnonymousMastery, setLearnerIdCookie } from "@/features/assessments/mastery-store";
import { apiFailure, apiSuccess } from "@/types/api";
import { clearDemoStudentSession } from "@/lib/auth/student-session";
import { clearDemoTeacherSession } from "@/lib/auth/teacher-session";
import { crossOriginResponse, isSameOriginRequest } from "@/lib/request-origin";

const credentialsSchema = z.object({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(1024),
}).strict();

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return crossOriginResponse();
  // Credential-stuffing guardrail: generous for a human retrying a password,
  // tight enough to slow automated guessing. Per-instance in-memory limit
  // (see src/lib/rate-limit.ts) — a guardrail, not account lockout.
  const limit = checkRateLimit(rateLimitKey(request, "auth-signin"), 10, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const auth = getNeonAuth();
  if (!auth) {
    return Response.json(apiFailure(
      "AUTH_NOT_CONFIGURED",
      "Real accounts are not configured yet. Use Try demo on the home page for now.",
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

  const emailLimit = checkRateLimit(`auth-signin-email:${parsed.data.email.trim().toLowerCase()}`, 10, 60_000);
  if (!emailLimit.allowed) return rateLimitResponse(emailLimit.retryAfterSeconds);

  const { data, error } = await auth.signIn.email({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  const user = data?.user;
  if (error || !user) {
    return Response.json(apiFailure("INVALID_LOGIN", "Check your email and password and try again."), { status: 401 });
  }

  const email = user.email ?? parsed.data.email;
  const { role, requestedRole } = await ensureStudentProfile(user.id, email);

  // First sign-in for this browser: move signed-anonymous progress onto
  // the account (the HMAC cookie is the proof; account ids can never be
  // a migration source), then clear the learner cookie — identity is
  // session-derived from here. A failed migration never blocks sign-in.
  const anonymousId = await getAnonymousLearnerId();
  if (anonymousId && anonymousId !== user.id) {
    await migrateAnonymousMastery(anonymousId, user.id);
  }
  // Signing in ends any demo in this browser: demo cookies must not
  // outlive sign-in and override the account's role/workspace.
  await clearDemoStudentSession();
  await clearDemoTeacherSession();
  await setLearnerIdCookie(user.id);

  return Response.json(apiSuccess({
    mode: "authenticated" as const,
    role,
    requestedRole,
    email,
  }));
}
