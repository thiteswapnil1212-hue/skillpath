import { cookies } from "next/headers";
import { getAuthenticatedUser } from "@/lib/auth/session";

const DEMO_TEACHER_COOKIE = "skillpath_demo_teacher_id";
const DEMO_ACTIVE_COOKIE = "skillpath_demo_active";

export type TeacherSession = { id: string; email: string; mode: "demo" | "authenticated" };

/**
 * Demo teacher access is on by default so the public demo keeps working
 * with no configuration. Setting TEACHER_DEMO_MODE=false in the deployment
 * environment turns it off completely: the demo-login route refuses and a
 * demo cookie no longer resolves to a session. A demo session is always
 * mode "demo" with the fixed demo identity — it is never an authenticated
 * teacher account and its data stays in the demo store.
 */
export function isTeacherDemoModeEnabled(): boolean {
  return process.env.TEACHER_DEMO_MODE !== "false";
}

export async function getTeacherSession(): Promise<TeacherSession | null> {
  if (process.env.NODE_ENV === "test") return { id: "demo-teacher", email: "demo-teacher", mode: "demo" };

  // An actively entered demo wins over a signed-in account (see
  // student-session); exiting the demo restores the account.
  const cookieStoreEarly = await cookies();
  if (isTeacherDemoModeEnabled()
    && cookieStoreEarly.get(DEMO_ACTIVE_COOKIE)?.value === "teacher"
    && cookieStoreEarly.get(DEMO_TEACHER_COOKIE)?.value === "demo-teacher") {
    return { id: "demo-teacher", email: "demo-teacher", mode: "demo" };
  }

  const user = await getAuthenticatedUser();
  if (user && user.role === "teacher") {
    return { id: user.id, email: user.email || "teacher", mode: "authenticated" };
  }

  const cookieStore = await cookies();
  if (isTeacherDemoModeEnabled() && cookieStore.get(DEMO_TEACHER_COOKIE)?.value === "demo-teacher") {
    return { id: "demo-teacher", email: "demo-teacher", mode: "demo" };
  }

  return null;
}

export async function setDemoTeacherSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(DEMO_TEACHER_COOKIE, "demo-teacher", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  cookieStore.set(DEMO_ACTIVE_COOKIE, "teacher", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearDemoTeacherSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(DEMO_TEACHER_COOKIE);
  if (cookieStore.get(DEMO_ACTIVE_COOKIE)?.value === "teacher") {
    cookieStore.delete(DEMO_ACTIVE_COOKIE);
  }
}
