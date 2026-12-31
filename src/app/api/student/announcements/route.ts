import { apiFailure, apiSuccess } from "@/types/api";
import { getStudentSession } from "@/lib/auth/student-session";
import {
  AnnouncementsUnavailableError,
  listStudentAnnouncements,
} from "@/features/classes/announcements-server";

export async function GET(): Promise<Response> {
  const session = await getStudentSession();
  if (!session || session.mode !== "authenticated") {
    return Response.json(apiFailure("STUDENT_AUTH_REQUIRED", "Sign in as a student to see class announcements. Demo announcements stay on this device only."), { status: 401 });
  }
  try {
    return Response.json(apiSuccess({ announcements: await listStudentAnnouncements(session.id) }));
  } catch (error) {
    if (error instanceof AnnouncementsUnavailableError) {
      return Response.json(apiFailure(error.code, error.message), { status: 503 });
    }
    return Response.json(apiFailure("ANNOUNCEMENTS_FAILED", "Announcements could not be loaded."), { status: 500 });
  }
}
