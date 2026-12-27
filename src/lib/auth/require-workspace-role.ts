import { redirect } from "next/navigation";
import type { AppRole } from "@/lib/auth/authorization";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { getStudentSession } from "@/lib/auth/student-session";
import { getTeacherSession } from "@/lib/auth/teacher-session";

export async function requireWorkspaceRole(role: AppRole): Promise<void> {
  // An actively entered demo opens its workspace even when a signed-in
  // account of the other role exists in this browser.
  if (role === "student" && (await getStudentSession())?.mode === "demo") return;
  if (role === "teacher" && (await getTeacherSession())?.mode === "demo") return;

  // A signed-in account with the other role gets a clear mismatch message
  // on the right login page instead of a silent bounce.
  const user = await getAuthenticatedUser();
  if (user && user.role && user.role !== role) redirect(`/login/${role}?reason=role`);

  if (role === "student") {
    const studentSession = await getStudentSession();
    if (!studentSession) redirect("/login/student");
    return;
  }

  const teacherSession = await getTeacherSession();
  if (!teacherSession) redirect(`/login/${role}`);
}
