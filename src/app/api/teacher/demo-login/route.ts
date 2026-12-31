import { z } from "zod";
import { clearDemoTeacherSession, getExistingDemoTeacherId, isTeacherDemoModeEnabled, setDemoTeacherSession } from "@/lib/auth/teacher-session";
import { CookieSecretNotConfiguredError } from "@/lib/auth/signed-cookie";
import { apiFailure, apiSuccess } from "@/types/api";
import { checkRateLimit, rateLimitKey, rateLimitResponse } from "@/lib/rate-limit";

const credentialsSchema = z.object({ email: z.string().trim().min(1).max(254), password: z.string().min(1).max(1024) }).strict();

export async function POST(request: Request): Promise<Response> {
  // Demo entry is intentionally open, but not a loop target: cap session
  // minting per IP (per-instance in-memory; see src/lib/rate-limit.ts).
  const limit = checkRateLimit(rateLimitKey(request, "teacher-demo-login"), 20, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
  if (!isTeacherDemoModeEnabled()) return Response.json(apiFailure("DEMO_MODE_DISABLED", "Use your authorized teacher account."), { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 }); }
  const parsed = credentialsSchema.safeParse(body);
  if (!parsed.success) return Response.json(apiFailure("INVALID_CREDENTIALS", "Enter any non-empty email or name and password."), { status: 400 });

  try {
    await setDemoTeacherSession(await getExistingDemoTeacherId());
  } catch (error) {
    if (error instanceof CookieSecretNotConfiguredError) {
      return Response.json(apiFailure(error.code, error.message), { status: 503 });
    }
    throw error;
  }
  return Response.json(apiSuccess({ email: parsed.data.email.trim().toLowerCase(), demoMode: true }));
}

export async function DELETE(): Promise<Response> {
  await clearDemoTeacherSession();
  return Response.json(apiSuccess({ signedOut: true }));
}
