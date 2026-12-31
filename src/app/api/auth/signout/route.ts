import { getNeonAuth } from "@/lib/auth/neon-auth";
import { clearDemoStudentSession } from "@/lib/auth/student-session";
import { clearDemoTeacherSession } from "@/lib/auth/teacher-session";
import { clearLearnerIdCookie } from "@/features/assessments/mastery-store";
import { apiSuccess } from "@/types/api";
import { crossOriginResponse, isSameOriginRequest } from "@/lib/request-origin";

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return crossOriginResponse();
  // End the Neon Auth session when one exists; a missing session is not an
  // error. Demo sessions are cleared too, and the learner cookie is dropped
  // so the next anonymous visit starts a fresh id instead of writing into
  // the signed-out account's mastery row.
  const auth = getNeonAuth();
  if (auth) {
    try {
      await auth.signOut();
    } catch {
      // Signing out locally is enough when the session is already gone.
    }
  }
  await clearDemoStudentSession();
  await clearDemoTeacherSession();
  await clearLearnerIdCookie();
  return Response.json(apiSuccess({ signedOut: true }));
}
