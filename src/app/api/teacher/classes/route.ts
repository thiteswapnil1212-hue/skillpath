import { z } from "zod";
import { createClass, listTeacherClasses } from "@/features/classes/classes";
import { getTeacherSession } from "@/lib/auth/teacher-session";
import { apiFailure, apiSuccess } from "@/types/api";

const createClassSchema = z.object({ name: z.string().trim().min(1).max(80) }).strict();

export async function GET(): Promise<Response> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") {
    return Response.json(apiFailure("DEMO_MODE", session
      ? "You are exploring in teacher demo mode. Real classes and invite codes need the database connected and a teacher account."
      : "Sign in as a teacher to manage classes."), { status: 401 });
  }
  try {
    const classes = await listTeacherClasses();
    if (classes === null) {
      return Response.json(apiFailure("SUPABASE_NOT_CONFIGURED", "Classes need Supabase. Configure it first."), { status: 503 });
    }
    return Response.json(apiSuccess({ classes }));
  } catch (error) {
    return Response.json(apiFailure("CLASS_LIST_FAILED", error instanceof Error ? error.message : "Classes could not be listed."), { status: 500 });
  }
}

export async function POST(request: Request): Promise<Response> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") {
    return Response.json(apiFailure("DEMO_MODE", session
      ? "Demo mode cannot create real classes yet — connect the database and sign in as a teacher to create classes with invite codes."
      : "Sign in as a teacher to create a class."), { status: 401 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 });
  }
  const parsed = createClassSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(apiFailure("INVALID_CLASS", "Give the class a name of 1-80 characters."), { status: 400 });
  }
  try {
    const created = await createClass(parsed.data.name);
    if (!created) {
      return Response.json(apiFailure("SUPABASE_NOT_CONFIGURED", "Classes need Supabase. Configure it first."), { status: 503 });
    }
    return Response.json(apiSuccess({ class: created }), { status: 201 });
  } catch (error) {
    return Response.json(apiFailure("CLASS_CREATE_FAILED", error instanceof Error ? error.message : "The class could not be created."), { status: 500 });
  }
}
