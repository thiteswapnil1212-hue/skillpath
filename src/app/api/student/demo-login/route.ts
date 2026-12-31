import { z } from "zod";
import { randomUUID } from "node:crypto";
import { clearDemoStudentSession, getExistingDemoStudentId, isStudentDemoModeEnabled, setDemoStudentSession } from "@/lib/auth/student-session";
import { apiFailure, apiSuccess } from "@/types/api";
import { checkRateLimit, rateLimitKey, rateLimitResponse } from "@/lib/rate-limit";
import { CookieSecretNotConfiguredError } from "@/lib/auth/signed-cookie";

const credentialsSchema = z.object({ email: z.string().trim().min(1).max(254), password: z.string().min(1).max(1024) }).strict();

export async function POST(request: Request): Promise<Response> {
  // Demo entry is intentionally open, but not a loop target: cap session
  // minting per IP (per-instance in-memory; see src/lib/rate-limit.ts).
  const limit = checkRateLimit(rateLimitKey(request, "student-demo-login"), 20, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
  if (!isStudentDemoModeEnabled()) {
    return Response.json(apiFailure("DEMO_MODE_DISABLED", "Demo student access is disabled. Use your assigned student account."), { status: 403 });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 });
  }
  const parsed = credentialsSchema.safeParse(body);
  if (!parsed.success) return Response.json(apiFailure("INVALID_CREDENTIALS", "Enter any non-empty email or name and password."), { status: 400 });

  try {
    await setDemoStudentSession((await getExistingDemoStudentId()) ?? randomUUID());
  } catch (error) {
    if (error instanceof CookieSecretNotConfiguredError) {
      return Response.json(apiFailure(error.code, error.message), { status: 503 });
    }
    throw error;
  }
  return Response.json(apiSuccess({ demoMode: true }));
}

export async function DELETE(): Promise<Response> {
  await clearDemoStudentSession();
  return Response.json(apiSuccess({ signedOut: true }));
}
