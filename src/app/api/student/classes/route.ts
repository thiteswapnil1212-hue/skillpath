import { listStudentClasses } from "@/features/classes/classes";
import { getStudentSession } from "@/lib/auth/student-session";
import { apiFailure, apiSuccess } from "@/types/api";

export async function GET(): Promise<Response> {
  const session = await getStudentSession();
  if (!session || session.mode !== "authenticated") {
    return Response.json(apiFailure("AUTHENTICATION_REQUIRED", "Sign in to see your classes."), { status: 401 });
  }
  try {
    const classes = await listStudentClasses();
    if (classes === null) {
      return Response.json(apiFailure("DATABASE_NOT_CONFIGURED", "Classes are not available right now. Try again later."), { status: 503 });
    }
    return Response.json(apiSuccess({ classes }));
  } catch (error) {
    return Response.json(apiFailure("CLASS_LIST_FAILED", error instanceof Error ? error.message : "Your classes could not be listed."), { status: 500 });
  }
}
