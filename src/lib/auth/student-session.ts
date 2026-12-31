import { cookies } from "next/headers";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { signIdentityCookie, verifyIdentityCookie } from "@/lib/auth/signed-cookie";

const DEMO_STUDENT_COOKIE = "skillpath_demo_student_id";
/** Set only while the user is actively in the demo; cleared on sign-in/out. */
export const DEMO_ACTIVE_COOKIE = "skillpath_demo_active_student";
const LEGACY_DEMO_ACTIVE_COOKIE = "skillpath_demo_active";
const LEARNER_COOKIE = "skillpath_learner_id";
const studentIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type StudentSession = {
  id: string;
  email: string;
  mode: "demo" | "authenticated";
  createdAt?: string;
  lastActivityAt?: string;
};

/**
 * Demo student access is opt-in: only STUDENT_DEMO_MODE exactly "true"
 * enables it (fail-closed in production and everywhere else). The
 * demo-login route refuses and demo cookies stop resolving otherwise.
 * A demo session is always mode "demo" with a per-browser, HMAC-signed
 * demo identity — it is never an authenticated account and its data
 * stays separated from real learners.
 */
export function isStudentDemoModeEnabled(): boolean {
  return process.env.STUDENT_DEMO_MODE === "true";
}

function verifiedDemoStudentId(cookieStore: Awaited<ReturnType<typeof cookies>>): string | null {
  const id = verifyIdentityCookie("demo-student", cookieStore.get(DEMO_STUDENT_COOKIE)?.value);
  return id && studentIdPattern.test(id) ? id : null;
}

export async function getStudentSession(): Promise<StudentSession | null> {
  const cookieStore = await cookies();
  // An actively entered demo wins over any signed-in account in this
  // browser, so "Try the demo" always shows the labelled demo workspace
  // with sample data — never the signed-in account's progress. Exiting
  // the demo clears the active flag and the account session resumes.
  if (isStudentDemoModeEnabled() && cookieStore.get(DEMO_ACTIVE_COOKIE)?.value === "1") {
    const demoId = verifiedDemoStudentId(cookieStore);
    if (demoId) {
      return { id: demoId, email: "demo-student", mode: "demo" };
    }
  }

  const user = await getAuthenticatedUser();
  if (user && user.role !== "teacher") {
    return { id: user.id, email: user.email || "learner", mode: "authenticated" };
  }

  if (!isStudentDemoModeEnabled()) return null;
  const id = verifiedDemoStudentId(cookieStore);
  if (!id) return null;
  return { id, email: "demo-student", mode: "demo" };
}

/** Existing demo id from cookie, so Try demo never mints a new identity. */
export async function getExistingDemoStudentId(): Promise<string | null> {
  const cookieStore = await cookies();
  return verifiedDemoStudentId(cookieStore);
}

export async function setDemoStudentSession(id: string): Promise<void> {
  const cookieStore = await cookies();
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  };
  cookieStore.set(DEMO_STUDENT_COOKIE, signIdentityCookie("demo-student", id), options);
  cookieStore.set(DEMO_ACTIVE_COOKIE, "1", options);
  cookieStore.delete(LEGACY_DEMO_ACTIVE_COOKIE);
  // The learner cookie carries the same demo id signed under the
  // demo-student purpose (never plain/forgeable, and never the
  // anon-learner purpose, so a demo id cannot be consumed as an
  // anonymous identity); mastery resolves it via the demo session.
  cookieStore.set(LEARNER_COOKIE, signIdentityCookie("demo-student", id), options);
  cookieStore.set("skillpath_identity", id, { ...options, httpOnly: false });
}

export async function clearDemoStudentSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(DEMO_STUDENT_COOKIE);
  cookieStore.delete(DEMO_ACTIVE_COOKIE);
  cookieStore.delete(LEGACY_DEMO_ACTIVE_COOKIE);
  cookieStore.delete(LEARNER_COOKIE);
  cookieStore.delete("skillpath_identity");
}

export async function isDemoStudentIdentity(id: string): Promise<boolean> {
  if (!isStudentDemoModeEnabled()) return false;
  const cookieStore = await cookies();
  return verifiedDemoStudentId(cookieStore) === id && studentIdPattern.test(id);
}
