import { cookies } from "next/headers";
import { getAuthenticatedUser } from "@/lib/auth/session";

const DEMO_STUDENT_COOKIE = "skillpath_demo_student_id";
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
 * Demo student access is on by default so the public demo keeps working
 * with no configuration. Setting STUDENT_DEMO_MODE=false in the deployment
 * environment turns it off completely: the demo-login route refuses and a
 * demo cookie no longer resolves to a session. A demo session is always
 * mode "demo" with a per-browser demo identity — it is never an
 * authenticated account and its data stays separated from real learners.
 */
export function isStudentDemoModeEnabled(): boolean {
  return process.env.STUDENT_DEMO_MODE !== "false";
}

export async function getStudentSession(): Promise<StudentSession | null> {
  // A signed-in account always wins over the demo cookie. Accounts whose
  // role is teacher are not student sessions; they fall through to the demo
  // check below and otherwise get a role-mismatch redirect.
  const user = await getAuthenticatedUser();
  if (user && user.role !== "teacher") {
    return { id: user.id, email: user.email || "learner", mode: "authenticated" };
  }

  if (!isStudentDemoModeEnabled()) return null;
  const cookieStore = await cookies();
  const id = cookieStore.get(DEMO_STUDENT_COOKIE)?.value;
  if (!id || !studentIdPattern.test(id)) return null;
  return { id, email: "demo-student", mode: "demo" };
}

/** Existing demo id from cookie, so Try demo never mints a new identity. */
export async function getExistingDemoStudentId(): Promise<string | null> {
  const cookieStore = await cookies();
  const id = cookieStore.get(DEMO_STUDENT_COOKIE)?.value;
  return id && studentIdPattern.test(id) ? id : null;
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
  cookieStore.set(DEMO_STUDENT_COOKIE, id, options);
  cookieStore.set(LEARNER_COOKIE, id, options);
  cookieStore.set("skillpath_identity", id, { ...options, httpOnly: false });
}

export async function clearDemoStudentSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(DEMO_STUDENT_COOKIE);
  cookieStore.delete(LEARNER_COOKIE);
  cookieStore.delete("skillpath_identity");
}

export async function isDemoStudentIdentity(id: string): Promise<boolean> {
  if (!isStudentDemoModeEnabled()) return false;
  const cookieStore = await cookies();
  if (cookieStore.get(DEMO_STUDENT_COOKIE)?.value !== id) return false;
  return studentIdPattern.test(id);
}
