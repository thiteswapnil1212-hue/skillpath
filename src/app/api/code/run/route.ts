import { handleCodeExecutionRequest } from "@/features/code-execution";
import { getCodeExecutionProvider } from "@/lib/execution/provider";
import { recordRemoteExecutionUsage } from "@/lib/execution/usage";
import { getStudentSession } from "@/lib/auth/student-session";
import { getTeacherSession } from "@/lib/auth/teacher-session";
import { apiFailure } from "@/types/api";

export async function POST(request: Request): Promise<Response> {
  // Remote execution is login-only: only a signed-in (non-demo) account may
  // spend billable provider runs. Python and JavaScript run locally in the
  // browser and never reach this route.
  const studentSession = await getStudentSession();
  const teacherSession = studentSession?.mode === "authenticated" ? null : await getTeacherSession();
  const session = studentSession?.mode === "authenticated"
    ? studentSession
    : teacherSession?.mode === "authenticated" ? teacherSession : null;
  if (!session) {
    return Response.json(apiFailure("REMOTE_EXECUTION_LOGIN_REQUIRED", "Remote code execution needs a signed-in account. Python and JavaScript still run locally in your browser."), { status: 401 });
  }

  const provider = getCodeExecutionProvider();
  return handleCodeExecutionRequest(request, provider, undefined, {
    userId: session.id,
    kind: "run",
    onUsage: (detail) => {
      void recordRemoteExecutionUsage({
        occurredAt: new Date().toISOString(),
        userId: session.id,
        provider: provider?.id ?? "none",
        language: detail.language,
        kind: "run",
        outcome: detail.outcome,
        durationMs: detail.durationMs,
      });
    },
  });
}
