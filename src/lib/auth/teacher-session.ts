import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { signIdentityCookie, verifyIdentityCookie } from "@/lib/auth/signed-cookie";

const DEMO_TEACHER_COOKIE = "skillpath_demo_teacher_id";
const DEMO_ACTIVE_COOKIE = "skillpath_demo_active_teacher";
const LEGACY_DEMO_ACTIVE_COOKIE = "skillpath_demo_active";

export type TeacherSession = { id: string; email: string; mode: "demo" | "authenticated" };

/**
 * Demo teacher access is opt-in: only TEACHER_DEMO_MODE exactly "true"
 * enables it (fail-closed in production and everywhere else). The
 * demo-login route refuses and demo cookies stop resolving otherwise.
 * Each browser gets its own HMAC-signed demo identity
 * ("demo-teacher:<uuid>") — never the old shared, forgeable constant —
 * so one visitor cannot deface another visitor's demo workspace, and a
 * demo session is never an authenticated teacher account. Cost and
 * privacy routes (question generation, execution usage) additionally
 * require an authenticated teacher; demo mode never reaches them.
 */
export function isTeacherDemoModeEnabled(): boolean {
  return process.env.TEACHER_DEMO_MODE === "true";
}

const DEMO_TEACHER_ID_PATTERN = /^demo-teacher:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isDemoTeacherId(id: string): boolean {
  return DEMO_TEACHER_ID_PATTERN.test(id);
}

function verifiedDemoTeacherId(cookieStore: Awaited<ReturnType<typeof cookies>>): string | null {
  const id = verifyIdentityCookie("demo-teacher", cookieStore.get(DEMO_TEACHER_COOKIE)?.value);
  return id && isDemoTeacherId(id) ? id : null;
}

/** Existing verified demo teacher id from cookie, so re-entry keeps identity. */
export async function getExistingDemoTeacherId(): Promise<string | null> {
  const cookieStore = await cookies();
  return verifiedDemoTeacherId(cookieStore);
}

export async function getTeacherSession(): Promise<TeacherSession | null> {
  // No test-environment shortcut: tests mock this module explicitly, so a
  // stray NODE_ENV=test can never grant teacher access to everyone.
  // An actively entered demo wins over a signed-in account (see
  // student-session); exiting the demo restores the account.
  const cookieStoreEarly = await cookies();
  if (isTeacherDemoModeEnabled()
    && cookieStoreEarly.get(DEMO_ACTIVE_COOKIE)?.value === "teacher") {
    const demoId = verifiedDemoTeacherId(cookieStoreEarly);
    if (demoId) return { id: demoId, email: "demo-teacher", mode: "demo" };
  }

  const user = await getAuthenticatedUser();
  if (user && user.role === "teacher") {
    return { id: user.id, email: user.email || "teacher", mode: "authenticated" };
  }

  const cookieStore = await cookies();
  if (isTeacherDemoModeEnabled()) {
    const demoId = verifiedDemoTeacherId(cookieStore);
    if (demoId) return { id: demoId, email: "demo-teacher", mode: "demo" };
  }

  return null;
}

export async function setDemoTeacherSession(existingId?: string | null): Promise<string> {
  const cookieStore = await cookies();
  const id = existingId && isDemoTeacherId(existingId) ? existingId : `demo-teacher:${randomUUID()}`;
  cookieStore.set(DEMO_TEACHER_COOKIE, signIdentityCookie("demo-teacher", id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  cookieStore.delete(LEGACY_DEMO_ACTIVE_COOKIE);
  cookieStore.set(DEMO_ACTIVE_COOKIE, "teacher", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return id;
}

export async function clearDemoTeacherSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(DEMO_TEACHER_COOKIE);
  cookieStore.delete(DEMO_ACTIVE_COOKIE);
  cookieStore.delete(LEGACY_DEMO_ACTIVE_COOKIE);
}
