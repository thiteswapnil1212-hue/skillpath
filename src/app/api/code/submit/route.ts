import { runCountDownHiddenTests } from "@/features/code-execution";
import { isArenaMissionId, runMissionHiddenTests } from "@/features/code-execution/mission-tests";
import { MISSION_CONCEPTS, updateMissionMasteryFromSubmission } from "@/features/code-execution/mastery";
import { getOrCreateLearnerId, getLearnerMastery, saveLearnerMastery } from "@/features/assessments/mastery-store";
import { recordStudentLearningEvent } from "@/features/student-portal/events";
import { getStudentSession } from "@/lib/auth/student-session";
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
      return Response.json(apiFailure("EXECUTION_PROVIDER_NOT_CONFIGURED", "Code execution is disabled. Configure Judge0 with JUDGE0_API_URL (and JUDGE0_API_KEY when required), or configure JDoodle server credentials."), { status: 503 });
    case "provider-misconfigured":
      return Response.json(apiFailure("EXECUTION_PROVIDER_MISCONFIGURED", "The execution provider is not configured correctly on the server."), { status: 503 });
    case "provider-quota-exhausted":
      return Response.json(apiFailure("EXECUTION_PROVIDER_QUOTA_EXHAUSTED", "The execution provider has reached its available run quota."), { status: 503 });
    case "provider-timeout":
      return Response.json(apiFailure("EXECUTION_PROVIDER_TIMEOUT", "The execution provider did not respond before the 12-second timeout."), { status: 504 });
    case "provider-unavailable":
      return Response.json(apiFailure("EXECUTION_PROVIDER_UNAVAILABLE", "The execution provider is temporarily unavailable."), { status: 503 });
    default:
      return Response.json(apiFailure("EXECUTION_PROVIDER_ERROR", "The execution provider could not run the hidden tests."), { status: 502 });
  }
}

export async function POST(request: Request): Promise<Response> {
  // Hidden-test submissions run submitted code on the billable remote
  // provider, so they are login-only like ad-hoc runs. Anonymous and demo
  // sessions never reach the provider.
  const session = await getStudentSession();
  if (!session || session.mode !== "authenticated") {
    return Response.json(apiFailure("REMOTE_EXECUTION_LOGIN_REQUIRED", "Remote code execution needs a signed-in account. Sign in to submit TypeScript solutions; Python and JavaScript hidden tests still run locally in your browser."), { status: 401 });
  }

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
      return Response.json(apiFailure("REMOTE_EXECUTION_QUOTA_EXCEEDED", `You have used your ${quota.limit} remote runs for today. Remote runs reset tomorrow; Python and JavaScript still run locally in your browser.`), { status: 429 });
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
  let learnerId: string;
  let currentMastery: ConceptMastery[];
  try {
    learnerId = await getOrCreateLearnerId();
    currentMastery = await getLearnerMastery(learnerId) ?? [];
  } catch (error) {
    console.error("Could not load mastery for code submission.", error);
    const failure = persistenceErrorDetails(error, "MASTERY_PERSISTENCE_FAILED", "Hidden tests ran, but saved mastery could not be loaded.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }

  const mastery = updateMissionMasteryFromSubmission(
    currentMastery,
    result.passed / result.total >= 0.6,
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

  // Best-effort telemetry: record the submission as a learning event when a
  // student session exists, so streaks and timelines include arena work.
  // The recorder never throws; a failure here must not change the response.
  try {
    const session = await getStudentSession();
    if (session) {
      await recordStudentLearningEvent(session.id, "mission_submitted", {
        conceptId: (MISSION_CONCEPTS[missionId] ?? ["loops"])[0],
        metadata: { missionId, passed: result.passed, total: result.total },
      });
    }
  } catch (error) {
    console.error("Mission submission event could not be recorded.", error);
  }

  return Response.json(apiSuccess({ ...result, mastery }));
}
