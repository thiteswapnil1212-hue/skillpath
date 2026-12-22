import { z } from "zod";
import { joinClassByInviteCode } from "@/features/classes/classes";
import { getStudentSession } from "@/lib/auth/student-session";
import { apiFailure, apiSuccess } from "@/types/api";
import { checkRateLimit, rateLimitKey, rateLimitResponse } from "@/lib/rate-limit";

const joinSchema = z.object({ inviteCode: z.string().trim().min(1).max(16) }).strict();

export async function POST(request: Request): Promise<Response> {
  // Invite codes are short; slow down guessing. A student typing the code
  // from their teacher never comes close to this. Per-instance in-memory
  // limit (see src/lib/rate-limit.ts).
  const limit = checkRateLimit(rateLimitKey(request, "class-join"), 10, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const session = await getStudentSession();
  if (!session || session.mode !== "authenticated") {
    return Response.json(apiFailure("AUTHENTICATION_REQUIRED", "Sign in to join a class."), { status: 401 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 });
  }
  const parsed = joinSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(apiFailure("INVALID_INVITE_CODE", "Enter the invite code from your teacher."), { status: 400 });
  }
  try {
    const joined = await joinClassByInviteCode(parsed.data.inviteCode);
    if (joined === null) {
      return Response.json(apiFailure("CLASS_NOT_FOUND", "No class uses that invite code. Check it and try again."), { status: 404 });
    }
    return Response.json(apiSuccess({ class: joined }), { status: 201 });
  } catch (error) {
    return Response.json(apiFailure("JOIN_FAILED", error instanceof Error ? error.message : "The class could not be joined."), { status: 500 });
  }
}
