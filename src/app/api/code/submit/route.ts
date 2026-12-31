import { runCountDownHiddenTests } from "@/features/code-execution";
import { isArenaMissionId, runMissionHiddenTests } from "@/features/code-execution/mission-tests";
import { MISSION_CONCEPTS, updateMissionMasteryFromSubmission } from "@/features/code-execution/mastery";
import { getLearnerMastery, saveLearnerMastery } from "@/features/assessments/mastery-store";
import { checkRateLimit, rateLimitKeyForIdentity, rateLimitResponse } from "@/lib/rate-limit";
import { recordStudentLearningEvent } from "@/features/student-portal/events";
import { getStudentSession } from "@/lib/auth/student-session";
import { getTeacherSession } from "@/lib/auth/teacher-session";
import { apiFailure, apiSuccess } from "@/types/api";
import type { ConceptMastery } from "@/types/domain";
import { readBoundedJson } from "@/features/code-execution/handler";
import { validateCodeExecutionRequest } from "@/features/code-execution/validation";
import { getCodeExecutionProvider } from "@/lib/execution/provider";
import { checkRemoteExecutionQuota } from "@/lib/execution/quota";
import { recordRemoteExecutionUsage } from "@/lib/execution/usage";
import { persistenceErrorDetails } from "@/lib/persistence";

function executionFailure(kind: string): Response {
  switch (kind) {
    case "provider-not-configured":
      return Response.json(apiFailure("EXECUTION_PROVIDER_NOT_CONFIGURED", "Remote grading is unavailable right now, but browser practice Submit for JavaScript and Python still works."), { status: 503 });
    case "provider-misconfigured":
      return Response.json(apiFailure("EXECUTION_PROVIDER_MISCONFIGURED", "Remote grading is unavailable right now, but browser practice Submit for JavaScript and Python still works."), { status: 503 });
    case "provider-quota-exhausted":
      return Response.json(apiFailure("EXECUTION_PROVIDER_QUOTA_EXHAUSTED", "Remote grading is unavailable right now (provider quota reached), but browser practice Submit for JavaScript and Python still works."), { status: 503 });
    case "provider-timeout":
      return Response.json(apiFailure("EXECUTION_PROVIDER_TIMEOUT", "Remote grading timed out, but browser practice Submit for JavaScript and Python still works."), { status: 504 });
    case "provider-unavailable":
      return Response.json(apiFailure("EXECUTION_PROVIDER_UNAVAILABLE", "Remote grading is temporarily unavailable, but browser practice Submit for JavaScript and Python still works."), { status: 503 });
    default:
      return Response.json(apiFailure("EXECUTION_PROVIDER_ERROR", "Remote grading could not run right now, but browser practice Submit for JavaScript and Python still works."), { status: 502 });
  }
}

export async function POST(request: Request): Promise<Response> {
  // This route is the OPTIONAL remote-grading path only. Browser Submit
  // for JavaScript and Python is separate working practice and does not
  // depend on this route or on a remote provider being configured.
  // Remote submissions run code on the billable provider, so they are
  // login-only (authenticated student or teacher); anonymous and demo
  // sessions never reach the provider. Mastery, quota, rate limiting and
  // usage are all keyed to the session account id — never a
  // cookie-claimed or client-supplied id.
  const studentSession = await getStudentSession();
  const teacherSession = studentSession?.mode === "authenticated" ? null : await getTeacherSession();
  const session = studentSession?.mode === "authenticated"
    ? studentSession
    : teacherSession?.mode === "authenticated" ? teacherSession : null;
  if (!session) {
    return Response.json(apiFailure("REMOTE_EXECUTION_LOGIN_REQUIRED", "Sign in to use optional remote grading. Browser practice Submit for JavaScript and Python still works."), { status: 401 });
  }
  const submitLimit = checkRateLimit(rateLimitKeyForIdentity(request, "code-submit", session.id), 20, 60_000);
  if (!submitLimit.allowed) return rateLimitResponse(submitLimit.retryAfterSeconds);

  const parsed = await readBoundedJson(request);
  if (!parsed.ok) return Response.json(parsed.error, { status: parsed.status });

  // missionId is read from the raw body: the execution validator only
  // passes language/sourceCode/stdin through. Unknown missions are a 400,
  // never silently run as countDown.
  const requestedMissionId = (parsed.data as Record<string, unknown> | null)?.missionId;
  if (requestedMissionId !== undefined && !isArenaMissionId(requestedMissionId)) {
    return Response.json(apiFailure("UNKNOWN_MISSION", "Unknown arena mission."), { status: 400 });
  }
  const missionId = isArenaMissionId(requestedMissionId) ? requestedMissionId : "loop-count";

  const validation = validateCodeExecutionRequest(parsed.data);
  if (!validation.ok) {
    return Response.json(apiFailure(validation.code, validation.message), { status: validation.status });
  }

  const provider = getCodeExecutionProvider();
  // The quota is only consulted once the request is valid and a provider is
  // configured: malformed requests and unconfigured deployments never burn
  // quota.
  if (provider) {
    const quota = checkRemoteExecutionQuota(session.id);
    if (!quota.allowed) {
      return Response.json(apiFailure("REMOTE_EXECUTION_QUOTA_EXCEEDED", `You have used your ${quota.limit} remote-graded runs for today. They reset tomorrow, and browser practice Submit for JavaScript and Python still works.`), { status: 429 });
    }
  }

  const startedAt = Date.now();
  const execution = missionId === "loop-count"
    ? await runCountDownHiddenTests(validation.data, provider)
    : await runMissionHiddenTests(validation.data, missionId, provider);
  const durationMs = Date.now() - startedAt;
  // Cost visibility: every remote submission is recorded (never the source
  // code). Recording is best-effort and never changes the response.
  void recordRemoteExecutionUsage({
    occurredAt: new Date().toISOString(),
    userId: session.id,
    provider: provider?.id ?? "none",
    language: validation.data.language,
    kind: "submit",
    outcome: execution.kind === "hidden-tests"
      ? `hidden-tests:${execution.result.passed}/${execution.result.total}`
      : execution.kind,
    durationMs,
  });
  if (execution.kind !== "hidden-tests") return executionFailure(execution.kind);

  const { result } = execution;
  // Session-derived identity only.
  const learnerId = session.id;
  let currentMastery: ConceptMastery[];
  try {
    currentMastery = await getLearnerMastery(learnerId) ?? [];
  } catch (error) {
    console.error("Could not load mastery for code submission.", error);
    const failure = persistenceErrorDetails(error, "MASTERY_PERSISTENCE_FAILED", "Hidden tests ran, but saved mastery could not be loaded.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }

  const mastery = updateMissionMasteryFromSubmission(
    currentMastery,
    result.total > 0 && result.passed / result.total >= 0.6,
    new Date(),
    MISSION_CONCEPTS[missionId] ?? ["loops"],
  );
  try {
    await saveLearnerMastery(learnerId, mastery);
  } catch (error) {
    console.error("Could not save mastery for code submission.", error);
    const failure = persistenceErrorDetails(error, "MASTERY_PERSISTENCE_FAILED", "Hidden tests ran, but mastery could not be saved.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }

  // Best-effort telemetry: record the submission as a learning event for
  // the authenticated session, so streaks and timelines include arena work.
  // The recorder never throws; a failure here must not change the response.
  try {
    await recordStudentLearningEvent(session.id, "mission_submitted", {
      conceptId: (MISSION_CONCEPTS[missionId] ?? ["loops"])[0],
      metadata: { missionId, passed: result.passed, total: result.total },
    });
  } catch (error) {
    console.error("Mission submission event could not be recorded.", error);
  }

  return Response.json(apiSuccess({ ...result, mastery }));
}
