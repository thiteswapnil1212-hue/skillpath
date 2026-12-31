import { z } from "zod";
import { getNeonAuth } from "@/lib/auth/neon-auth";
import { ensureStudentProfile } from "@/lib/auth/session";
import { checkRateLimit, rateLimitKey, rateLimitResponse } from "@/lib/rate-limit";
import { getAnonymousLearnerId, migrateAnonymousMastery, setLearnerIdCookie } from "@/features/assessments/mastery-store";
import { apiFailure, apiSuccess } from "@/types/api";
import { clearDemoStudentSession } from "@/lib/auth/student-session";
import { clearDemoTeacherSession } from "@/lib/auth/teacher-session";
import { crossOriginResponse, isSameOriginRequest } from "@/lib/request-origin";

const signupSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(1024),
  role: z.enum(["student", "teacher"]),
}).strict();

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return crossOriginResponse();
  // Account-creation spam guardrail (per-instance in-memory; see
  // src/lib/rate-limit.ts). Generous for real signups from one network.
  const limit = checkRateLimit(rateLimitKey(request, "auth-signup"), 10, 60_000);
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
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(apiFailure(
      "INVALID_SIGNUP",
      "Enter a valid email, a password of at least 8 characters, and choose Student or Teacher.",
    ), { status: 400 });
  }

  const emailLimit = checkRateLimit(`auth-signup-email:${parsed.data.email.trim().toLowerCase()}`, 5, 60_000);
  if (!emailLimit.allowed) return rateLimitResponse(emailLimit.retryAfterSeconds);

  const { data, error } = await auth.signUp.email({
    email: parsed.data.email,
    password: parsed.data.password,
    name: parsed.data.email.split("@")[0] || "Learner",
  });
  const user = data?.user;
  if (error || !user) {
    // Generic on purpose: distinguishing "email already registered" from
    // other failures lets anyone enumerate which emails have accounts.
    return Response.json(apiFailure("SIGNUP_FAILED", "The account could not be created. If you already have an account, sign in instead."), { status: 400 });
  }
  // Better Auth returns no session token when email confirmation is
  // required; never claim an authenticated session that does not exist.
  const needsConfirmation = !(data as { token?: string | null } | null)?.token;

  // The chosen role is recorded as a request, not a grant: the profile row
  // starts as role "student" with requested_role set, and an admin grants
  // "teacher" by SQL (see docs/SETUP.md). A teacher signup therefore lands
  // in the student workspace with a pending message instead of bouncing.
  const email = user.email ?? parsed.data.email;
  const { role, requestedRole } = await ensureStudentProfile(user.id, email, parsed.data.role);
  const teacherPending = requestedRole === "teacher" && role !== "teacher";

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
    mode: needsConfirmation ? "pending-confirmation" as const : "authenticated" as const,
    role,
    requestedRole,
    email,
    needsConfirmation,
    ...(teacherPending
      ? { message: "Teacher access is pending approval. You are in the student workspace until an admin grants teacher access." }
      : {}),
  }));
}
