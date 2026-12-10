import { handleCodeExecutionRequest } from "@/features/code-execution";
import { getCodeExecutionProvider } from "@/lib/execution/provider";
import { recordRemoteExecutionUsage } from "@/lib/execution/usage";
import { getStudentSession } from "@/lib/auth/student-session";
import { apiFailure } from "@/types/api";

export async function POST(request: Request): Promise<Response> {
  // Remote execution is login-only: only a signed-in (non-demo) account may
  // spend billable provider runs. Python and JavaScript run locally in the
  // browser and never reach this route.
  const session = await getStudentSession();
  if (!session || session.mode !== "authenticated") {
    return Response.json(apiFailure("REMOTE_EXECUTION_LOGIN_REQUIRED", "Remote code execution needs a signed-in account. Sign in to run TypeScript on the server; Python and JavaScript still run locally in your browser."), { status: 401 });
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
