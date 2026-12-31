import { z } from "zod";
import { apiFailure, apiSuccess } from "@/types/api";
import { getTeacherSession } from "@/lib/auth/teacher-session";
import {
  AnnouncementsUnavailableError,
  createTeacherAnnouncement,
  deleteTeacherAnnouncement,
  listTeacherAnnouncements,
} from "@/features/classes/announcements-server";

const createSchema = z.object({
  classId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(1000),
}).strict();

async function authenticatedTeacherId(): Promise<string | null> {
  const session = await getTeacherSession();
  return session?.mode === "authenticated" ? session.id : null;
}

function failure(error: unknown): Response {
  if (error instanceof AnnouncementsUnavailableError) {
    return Response.json(apiFailure(error.code, error.message), { status: 503 });
  }
  return Response.json(
    apiFailure("ANNOUNCEMENT_FAILED", error instanceof Error ? error.message : "Announcements could not be saved."),
    { status: 400 },
  );
}

export async function GET(): Promise<Response> {
  const ownerId = await authenticatedTeacherId();
  if (!ownerId) {
    return Response.json(apiFailure("TEACHER_AUTH_REQUIRED", "Sign in as a teacher. Demo announcements stay on this device only."), { status: 401 });
  }
  try {
    return Response.json(apiSuccess({ announcements: await listTeacherAnnouncements(ownerId) }));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  const ownerId = await authenticatedTeacherId();
  if (!ownerId) {
    return Response.json(apiFailure("TEACHER_AUTH_REQUIRED", "Sign in as a teacher to post to students. Demo announcements stay on this device only."), { status: 401 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(apiFailure("INVALID_ANNOUNCEMENT", "Add a title (up to 120 characters) and a message (up to 1,000 characters)."), { status: 400 });
  }
  try {
    const announcement = await createTeacherAnnouncement(ownerId, {
      classId: parsed.data.classId ?? null,
      title: parsed.data.title,
      body: parsed.data.body,
    });
    return Response.json(apiSuccess({ announcement }));
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request): Promise<Response> {
  const ownerId = await authenticatedTeacherId();
  if (!ownerId) {
    return Response.json(apiFailure("TEACHER_AUTH_REQUIRED", "Sign in as a teacher."), { status: 401 });
  }
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json(apiFailure("INVALID_ANNOUNCEMENT", "Announcement id is invalid."), { status: 400 });
  }
  try {
    const deleted = await deleteTeacherAnnouncement(ownerId, id);
    if (!deleted) {
      return Response.json(apiFailure("ANNOUNCEMENT_NOT_FOUND", "That announcement was not found."), { status: 404 });
    }
    return Response.json(apiSuccess({ deleted: true }));
  } catch (error) {
    return failure(error);
  }
}
