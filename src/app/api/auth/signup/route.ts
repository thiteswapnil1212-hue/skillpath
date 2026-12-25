import { z } from "zod";
import { getNeonAuth } from "@/lib/auth/neon-auth";
import { ensureStudentProfile } from "@/lib/auth/session";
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

  const { data, error } = await auth.signUp.email({
    email: parsed.data.email,
    password: parsed.data.password,
    name: parsed.data.email.split("@")[0] || "Learner",
  });
  const user = data?.user;
  if (error || !user) {
    return Response.json(apiFailure("SIGNUP_FAILED", "The account could not be created. Try a different email."), { status: 400 });
  }

  // The chosen role is recorded as a request, not a grant: the profile row
  // starts as role "student" with requested_role set, and an admin grants
  // "teacher" by SQL (see docs/SETUP.md). A teacher signup therefore lands
  // in the student workspace with a pending message instead of bouncing.
  const email = user.email ?? parsed.data.email;
  const { role, requestedRole } = await ensureStudentProfile(user.id, email, parsed.data.role);
  const teacherPending = requestedRole === "teacher" && role !== "teacher";

  const anonymousId = await getCurrentLearnerId();
  if (anonymousId && anonymousId !== user.id) {
    await migrateAnonymousMastery(anonymousId, user.id);
  }
  await setLearnerIdCookie(user.id);

  return Response.json(apiSuccess({
    mode: "authenticated" as const,
    role,
    requestedRole,
    email,
    needsConfirmation: false,
    ...(teacherPending
      ? { message: "Teacher access is pending approval. You are in the student workspace until an admin grants teacher access." }
      : {}),
  }));
}
