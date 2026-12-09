import { createSupabaseServerClient } from "@/lib/supabase/server";
import { clearDemoStudentSession } from "@/lib/auth/student-session";
import { clearDemoTeacherSession } from "@/lib/auth/teacher-session";
import { clearLearnerIdCookie } from "@/features/assessments/mastery-store";
import { apiSuccess } from "@/types/api";

export async function POST(): Promise<Response> {
  // End the Supabase session when one exists; a missing session is not an
  // error. Demo sessions are cleared too, and the learner cookie is dropped
  // so the next anonymous visit starts a fresh id instead of writing into
  // the signed-out account's mastery row.
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Signing out locally is enough when the session is already gone.
    }
  }
  await clearDemoStudentSession();
  await clearDemoTeacherSession();
  await clearLearnerIdCookie();
  return Response.json(apiSuccess({ signedOut: true }));
}
