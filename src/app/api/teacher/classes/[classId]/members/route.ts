import { listClassMembers } from "@/features/classes/classes";
import { getTeacherSession } from "@/lib/auth/teacher-session";
import { apiFailure, apiSuccess } from "@/types/api";

export async function GET(
  _request: Request,
  context: { params: Promise<{ classId: string }> },
): Promise<Response> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") {
    return Response.json(apiFailure("AUTHENTICATION_REQUIRED", "Sign in as a teacher to see class members."), { status: 401 });
  }
  const { classId } = await context.params;
  try {
    const members = await listClassMembers(classId);
    if (members === null) {
      return Response.json(apiFailure("SUPABASE_NOT_CONFIGURED", "Classes are not available right now. Try again later."), { status: 503 });
    }
    return Response.json(apiSuccess({ members }));
  } catch (error) {
    return Response.json(apiFailure("MEMBERS_FAILED", error instanceof Error ? error.message : "Members could not be listed."), { status: 500 });
  }
}
