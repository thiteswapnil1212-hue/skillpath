import { createHash } from "node:crypto";
import { getTeacherSession } from "@/lib/auth/teacher-session";
import { isRemoteExecutionUsageDate, listRemoteExecutionUsageDates, readRemoteExecutionUsage, remoteExecutionUsageDate, summarizeRemoteExecutionUsage } from "@/lib/execution/usage";
import { apiFailure, apiSuccess } from "@/types/api";

export async function GET(request: Request): Promise<Response> {
  const session = await getTeacherSession();
  if (!session || session.mode !== "authenticated") {
    return Response.json(apiFailure("TEACHER_AUTH_REQUIRED", "Sign in as a teacher to view remote execution usage. It is not available in demo mode."), { status: 401 });
  }

  const requestedDate = new URL(request.url).searchParams.get("date") ?? remoteExecutionUsageDate();
  if (!isRemoteExecutionUsageDate(requestedDate)) {
    return Response.json(apiFailure("INVALID_DATE", "Pass a date as YYYY-MM-DD."), { status: 400 });
  }

  try {
    const entries = await readRemoteExecutionUsage(requestedDate);
    const dates = await listRemoteExecutionUsageDates();
    // Raw account ids are not needed to read cost: show a stable short
    // pseudonym per user instead of the real id.
    const pseudonym = (userId: string) =>
      `user-${createHash("sha256").update(userId).digest("hex").slice(0, 12)}`;
    const summary = summarizeRemoteExecutionUsage(requestedDate, entries);
    return Response.json(apiSuccess({
      ...summary,
      byUser: summary.byUser.map((row) => ({ userId: pseudonym(row.userId), runs: row.runs })),
      entries: entries.slice(-200).map((entry) => ({ ...entry, userId: pseudonym(entry.userId) })),
      availableDates: dates,
      // On serverless hosts the local JSONL file does not survive between
      // instances, so an empty day may only mean the log lives in the
      // server logs ([remote-execution] lines) instead.
      note: entries.length === 0
        ? "No remote runs are recorded for this date in the local log. On serverless hosts usage is visible in the server logs instead."
        : undefined,
    }));
  } catch (error) {
    console.error("Remote execution usage could not be loaded.", error);
    return Response.json(apiFailure("EXECUTION_USAGE_UNAVAILABLE", "Remote execution usage could not be loaded."), { status: 503 });
  }
}
