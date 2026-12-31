import { buildMentorHintWithGenerated } from "@/features/ai-mentor";
import { apiFailure, apiSuccess } from "@/types/api";
import { checkRateLimit, rateLimitKeyForIdentity, rateLimitResponse } from "@/lib/rate-limit";
import { getStudentSession } from "@/lib/auth/student-session";
import { getTeacherSession } from "@/lib/auth/teacher-session";

export async function POST(request: Request): Promise<Response> {
  // Generated hints spend model quota: signed-in accounts only. Demo and
  // anonymous visitors get a clear sign-in message, not silent spend.
  const studentSession = await getStudentSession();
  const teacherSession = studentSession?.mode === "authenticated" ? null : await getTeacherSession();
  const identityId = studentSession?.mode === "authenticated"
    ? studentSession.id
    : teacherSession?.mode === "authenticated"
      ? teacherSession.id
      : null;
  if (!identityId) {
    return Response.json(apiFailure("AUTH_REQUIRED", "Sign in to use study hints."), { status: 401 });
  }
  const limit = checkRateLimit(rateLimitKeyForIdentity(request, "mentor-hint", identityId), 30, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 });
  }

  if (!body || typeof body !== "object" || typeof (body as Record<string, unknown>).query !== "string") {
    return Response.json(apiFailure("INVALID_QUERY", "A question is required."), { status: 400 });
  }
  const { query, conceptId } = body as Record<string, unknown>;
  if ((query as string).trim().length === 0 || (query as string).length > 2_000) {
    return Response.json(apiFailure("INVALID_QUERY", "Question must contain 1 to 2,000 characters."), { status: 400 });
  }
  if (conceptId !== undefined && (typeof conceptId !== "string" || conceptId.length > 80)) {
    return Response.json(apiFailure("INVALID_CONCEPT", "Concept id must be a short string."), { status: 400 });
  }

  // Generation failure of any kind fails closed inside
  // buildMentorHintWithGenerated: the response still succeeds with the
  // deterministic heuristic answer and generatedExplanation: null, so this
  // route never returns 500 for a generation problem. Only the student
  // question (never submitted source code) reaches the model, and only
  // through the retrieved concept notes.
  return Response.json(apiSuccess(await buildMentorHintWithGenerated(query as string, conceptId as string | undefined)));
}
