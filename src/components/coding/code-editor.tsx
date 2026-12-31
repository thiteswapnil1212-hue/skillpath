"use client";

import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { OnMount } from "@monaco-editor/react";
import type { IDisposable } from "monaco-editor";
import { Check, Footprints, Play, Send, Settings2 } from "lucide-react";
import type { ApiResponse } from "@/types/api";
import { isCodeExecutionResult, type CodeExecutionRequest, type CodeExecutionResult, type ConceptMastery, type SessionEvent, type VivaEvaluation, type VivaQuestion } from "@/types/domain";
import { ARENA_MISSION_DETAILS, conceptTitle } from "@/data/learning";
import { buildCountDownHarness, parseCountDownTestOutput, type CountDownTestResult } from "@/features/code-execution/count-down-tests";
import { buildMissionHarness, parseMissionTestOutput } from "@/features/code-execution/mission-tests";
import { MISSION_CONCEPTS, updateMissionMasteryFromSubmission } from "@/features/code-execution/mastery";
import { evaluateVivaAnswers, prepareGenericVivaForSubmit, prepareVivaForSubmit, updateVivaMastery } from "@/features/viva/viva";
import { VoiceVivaButton } from "@/components/coding/voice-viva-button";
import { clearCodeDraft, countLocalVivaAttempt, DEFAULT_EDITOR_SETTINGS, resolveLocalLearnerId, hasLocalVivaAttempt, markMissionCompleted, practiceSecondsBetween, readArenaLanguage, readPracticeSeconds, recordPracticeSeconds, readCodeDraft, readEditorSettings, readLocalMasteryRecord, writeArenaLanguage, writeCodeDraft, writeEditorSettings, writeLocalMasteryRecord, type EditorSettings } from "@/features/assessments/local-mastery-store";
import { MagneticButton } from "@/components/ui/magnetic-button";
import { AnimatedNumber } from "@/components/ui/text-animation";
import { arenaSessionHistoryStorageKey, arenaSessionStorageKey, isStoredArenaSession, readStoredArenaSessions } from "@/features/integrity/session-storage";
import { getStatus as getPyodideStatus, preloadPython, runPython, tracePython } from "@/lib/pyodide/pyodide-client";
import type { TraceResult } from "@/features/code-execution/trace";
import { TracePanel } from "@/components/coding/trace-panel";
import { CodeCheck } from "@/components/coding/code-check";
import { HintLadder } from "@/components/coding/hint-ladder";
import { ErrorExplanation } from "@/components/coding/error-explanation";
import { explainError } from "@/features/code-execution/error-explainer";
import { recordReviewEvent } from "@/features/assessments/spaced-repetition";
import { recordAttempt } from "@/features/assessments/solution-history";
import { highestHintLevel } from "@/features/assessments/hint-usage";
import { runJavaScript } from "@/lib/js/js-client";
import { buildSampleRunProgram, formatSampleResult, parseSampleRunOutput, sampleCallLabel, sampleMismatchNote, stripInternalMarkers } from "@/features/code-execution/sample-run";

const Monaco = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <div role="status" aria-label="Loading editor" className="h-[390px] space-y-3 bg-[#101b22] p-5"><div className="h-4 w-40 skeleton-shimmer rounded-full bg-white/10" /><div className="h-4 w-3/4 skeleton-shimmer rounded-full bg-white/[.07]" /><div className="h-4 w-2/3 skeleton-shimmer rounded-full bg-white/[.07]" /><div className="h-4 w-1/2 skeleton-shimmer rounded-full bg-white/[.07]" /></div>,
});

const SessionReplay = dynamic(() => import("@/components/coding/session-replay").then((mod) => mod.SessionReplay), {
  ssr: false,
  loading: () => <div role="status" aria-label="Loading" className="space-y-2 rounded-xl border border-white/10 px-4 py-3"><div className="h-3 w-32 skeleton-shimmer rounded-full bg-white/10" /><div className="h-3 w-2/3 skeleton-shimmer rounded-full bg-white/[.07]" /></div>,
});

function isApiFailure(payload: unknown): payload is Extract<ApiResponse<CodeExecutionResult>, { ok: false }> {
  if (!payload || typeof payload !== "object") return false;
  const candidate = payload as { ok?: unknown; error?: { code?: unknown; message?: unknown } };
  return candidate.ok === false && typeof candidate.error?.code === "string" && typeof candidate.error.message === "string";
}

interface CodeSubmissionResponse extends CountDownTestResult {
  mastery: { conceptId: string; probability: number; updatedAt?: string }[];
}

function isCodeSubmissionResponse(value: unknown): value is CodeSubmissionResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<CodeSubmissionResponse>;
  return Array.isArray(candidate.cases)
    && candidate.cases.length === 5
    && candidate.cases.every((testCase) => typeof testCase.caseId === "string" && typeof testCase.passed === "boolean")
    && typeof candidate.passed === "number"
    && candidate.total === 5
    && (candidate.verdict === "passed" || candidate.verdict === "failed")
    && Array.isArray(candidate.mastery)
    && candidate.mastery.every((item) => item
      && typeof item.conceptId === "string"
      && typeof item.probability === "number"
      && Number.isFinite(item.probability)
      && item.probability >= 0
      && item.probability <= 1);
}

function submitNonce(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function describeFailure(code: string | undefined, fallback: string) {
  switch (code) {
    case "EXECUTION_PROVIDER_NOT_CONFIGURED":
      return "TypeScript runs on the server and isn't available right now — Python and JavaScript work here.";
    case "REMOTE_EXECUTION_LOGIN_REQUIRED":
      return "Sign in to run TypeScript on the server — Python and JavaScript work here.";
    case "REMOTE_EXECUTION_QUOTA_EXCEEDED":
      return "You have used today's TypeScript runs. They reset tomorrow; Python and JavaScript work here.";
    case "EXECUTION_PROVIDER_UNAVAILABLE":
      return "TypeScript isn't available right now — Python and JavaScript work here.";
    case "EXECUTION_PROVIDER_MISCONFIGURED":
      return "TypeScript isn't available right now — Python and JavaScript work here.";
    case "EXECUTION_PROVIDER_QUOTA_EXHAUSTED":
      return "TypeScript runs are full for now — Python and JavaScript work here.";
    case "EXECUTION_PROVIDER_TIMEOUT":
      return "Timeout: the execution provider stopped waiting after 12 seconds.";
    case "MASTERY_PERSISTENCE_FAILED":
      return "The code ran, but mastery could not be saved. Please try again.";
    case "UNSUPPORTED_LANGUAGE":
      return "This language is not supported by the execution API.";
    case "SOURCE_REQUIRED":
      return "Add some source code before running it.";
    case "SOURCE_TOO_LARGE":
      return "The source code is over the API's 20,000 character limit.";
    case "STDIN_TOO_LARGE":
      return "Standard input is over the API's 5,000 character limit.";
    case "EXECUTION_PROVIDER_ERROR":
      return "The execution provider could not process this request.";
    default:
      return fallback;
  }
}

function describeResult(result: CodeExecutionResult) {
  if (result.status === "queued") return "Queued by provider; execution is not complete.";
  if (result.status === "completed") return "Provider reported execution complete.";
  switch (result.failureKind) {
    case "compile-error": return "Provider reported a compile error.";
    case "runtime-error": return "Provider reported a runtime error.";
    case "timeout": return "Provider reported an execution timeout.";
    default: return "Provider reported a failed execution.";
  }
}

function hasExecutionOutput(result: CodeExecutionResult) {
  if (result.output !== undefined) return result.output.length > 0;
  return result.stdout.length > 0 || result.stderr.length > 0;
}

/**
 * Best-effort learning-event telemetry for the arena. Posts to the student
 * events API and swallows every failure: a missing session, an offline
 * network, or a server error must never break running or submitting code.
 * Mission/viva events carry the mission in metadata, not an assignment id.
 */
async function postLearningEvent(
  type: "mission_started" | "mission_submitted" | "viva_completed",
  conceptId: string,
  metadata: Record<string, string | number | boolean>,
): Promise<void> {
  try {
    await fetch("/api/student/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, conceptId, metadata }),
    });
  } catch {
    // Telemetry only — ignore.
  }
}

export function CodeEditor({ learnerId: initialLearnerId, missionId }: { learnerId?: string; missionId?: string }) {
  const missionDetail = ARENA_MISSION_DETAILS[missionId ?? "loop-count"] ?? ARENA_MISSION_DETAILS["loop-count"];
  const activeMissionId = missionDetail.id;
  const isCountDownMission = activeMissionId === "loop-count";
  const [learnerId, setLearnerId] = useState(initialLearnerId ?? "");
  const [language, setLanguage] = useState<CodeExecutionRequest["language"]>("javascript");
  const [sourceCode, setSourceCode] = useState(missionDetail.starterCode.javascript);
  const [stdin, setStdin] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("Ready to run. Choose Run to execute your code.");
  const [errorCode, setErrorCode] = useState<string>();
  const [execution, setExecution] = useState<CodeExecutionResult | null>(null);
  const [submission, setSubmission] = useState<CodeSubmissionResponse | null>(null);
  const [pythonLoading, setPythonLoading] = useState(false);
  const [vivaQuestions, setVivaQuestions] = useState<VivaQuestion[]>([]);
  const [vivaAnswers, setVivaAnswers] = useState<Record<string, string>>({});
  const [vivaEvaluations, setVivaEvaluations] = useState<VivaEvaluation[]>([]);
  const [vivaUnderstandingScore, setVivaUnderstandingScore] = useState<number | null>(null);
  const [vivaMasteryCounted, setVivaMasteryCounted] = useState<boolean | null>(null);
  const [vivaMessage, setVivaMessage] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [timeline, setTimeline] = useState<SessionEvent[]>([]);
  const [timelineLoaded, setTimelineLoaded] = useState(false);
  const [timelineError, setTimelineError] = useState("");
  const [draftSaved, setDraftSaved] = useState(false);
  const [trace, setTrace] = useState<{ result: TraceResult; source: string } | null>(null);
  const [traceError, setTraceError] = useState("");
  const [editorSettings, setEditorSettings] = useState<EditorSettings>(DEFAULT_EDITOR_SETTINGS);
  const pasteAtRef = useRef(0);
  const executionPending = useRef(false);
  const localPythonMastery = useRef<ConceptMastery[]>([]);
  const editorSubscription = useRef<IDisposable | null>(null);
  const recordEventRef = useRef<(kind: SessionEvent["kind"], payload?: SessionEvent["payload"]) => void>(() => {});
  const missionStartedRef = useRef("");
  const practiceStartedAtRef = useRef<number>(Date.now());
  const [practiceSeconds, setPracticeSeconds] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const id = resolveLocalLearnerId(initialLearnerId);
        setLearnerId(id);
        localPythonMastery.current = readLocalMasteryRecord(id).mastery;
        setEditorSettings(readEditorSettings(id));
        setPracticeSeconds(readPracticeSeconds(id));
        practiceStartedAtRef.current = Date.now();
        const preferredLanguage = readArenaLanguage(id) ?? "javascript";
        setLanguage(preferredLanguage);
        if (preferredLanguage === "python") preloadPython();
        const draft = readCodeDraft(id, activeMissionId, preferredLanguage);
        if (draft !== null && draft !== missionDetail.starterCode[preferredLanguage]) {
          setSourceCode(draft);
          setDraftSaved(true);
          setMessage("Draft restored from this browser. Run or submit when ready.");
        } else if (preferredLanguage !== "javascript") {
          setSourceCode(missionDetail.starterCode[preferredLanguage]);
        }
      } catch (error) {
        setTimelineError(error instanceof Error ? error.message : "Local mastery could not be loaded.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialLearnerId]);

  function saveLocalMastery(mastery: ConceptMastery[]) {
    if (!learnerId) throw new Error("The learner profile is not ready for local progress.");
    const current = readLocalMasteryRecord(learnerId);
    writeLocalMasteryRecord(learnerId, { ...current, mastery });
    localPythonMastery.current = mastery;
  }

  useEffect(() => {
    if (!learnerId) return;
    queueMicrotask(() => {
      try {
        const stored = localStorage.getItem(arenaSessionStorageKey(learnerId));
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (!isStoredArenaSession(parsed) || parsed.learnerId !== learnerId) throw new Error("Saved arena session has an invalid format.");
          setSessionId(parsed.sessionId);
          setTimeline(parsed.events);
        } else {
          setSessionId(crypto.randomUUID());
        }
      } catch (error) {
        setSessionId(crypto.randomUUID());
        setTimelineError(error instanceof Error ? error.message : "Could not restore the saved session timeline.");
      } finally {
        setTimelineLoaded(true);
      }
    });
  }, [learnerId]);

  useEffect(() => {
    if (!timelineLoaded || !sessionId || !learnerId) return;
    queueMicrotask(() => {
      try {
        localStorage.setItem(arenaSessionStorageKey(learnerId), JSON.stringify({ sessionId, learnerId, events: timeline }));
        const currentSession = { sessionId, learnerId, events: timeline };
        const history = readStoredArenaSessions(learnerId).filter((session) => session.sessionId !== sessionId);
        localStorage.setItem(arenaSessionHistoryStorageKey(learnerId), JSON.stringify([currentSession, ...history].slice(0, 25)));
        setTimelineError("");
      } catch {
        setTimelineError("Could not save your session timeline.");
      }
    });
  }, [learnerId, sessionId, timeline, timelineLoaded]);

  const recordEvent = useCallback((kind: SessionEvent["kind"], payload?: SessionEvent["payload"]) => {
    if (!sessionId) return;
    const timestamp = new Date().toISOString();
    setTimeline((current) => {
      const last = current[current.length - 1];
      // Coalesce keystroke edits within 2s into one event and cap the
      // timeline: one event per keystroke grew storage unbounded.
      if (kind === "edit" && last?.kind === "edit"
        && Date.parse(timestamp) - Date.parse(last.occurredAt) < 2_000) {
        const merged = {
          ...last,
          payload: {
            charsInserted: (last.payload?.charsInserted ?? 0) + (payload?.charsInserted ?? 0),
            charsDeleted: (last.payload?.charsDeleted ?? 0) + (payload?.charsDeleted ?? 0),
            isPaste: last.payload?.isPaste === true || payload?.isPaste === true,
          },
        };
        return [...current.slice(0, -1), merged];
      }
      const previousTime = last ? Date.parse(last.occurredAt) : 0;
      const occurredAt = Date.parse(timestamp) <= previousTime
        ? new Date(previousTime + 1).toISOString()
        : timestamp;
      return [...current, {
        id: crypto.randomUUID(),
        sessionId,
        kind,
        occurredAt,
        ...(payload ? { payload } : {}),
      }].slice(-500);
    });
  }, [sessionId]);

  useLayoutEffect(() => {
    recordEventRef.current = recordEvent;
  }, [recordEvent]);

  const onEditorMount: OnMount = useCallback((editor) => {
    editorSubscription.current?.dispose();
    const pasteSubscription = editor.onDidPaste(() => { pasteAtRef.current = Date.now(); });
    const changeSubscription = editor.onDidChangeModelContent((change) => {
      const charsInserted = change.changes.reduce((total, item) => total + item.text.length, 0);
      const charsDeleted = change.changes.reduce((total, item) => total + item.rangeLength, 0);
      recordEventRef.current("edit", {
        charsInserted,
        charsDeleted,
        // Paste flag from the editor's own paste event timestamp, not a
        // microtask flag that any later change could consume.
        isPaste: Date.now() - pasteAtRef.current < 1_000,
      });
    });
    editorSubscription.current = { dispose: () => { pasteSubscription.dispose(); changeSubscription.dispose(); } };
  }, []);

  useEffect(() => () => editorSubscription.current?.dispose(), []);

  useEffect(() => {
    if (!timelineLoaded) return;
    const recordVisibility = () => recordEvent("focus-change", { hidden: document.visibilityState === "hidden" });
    document.addEventListener("visibilitychange", recordVisibility);
    return () => document.removeEventListener("visibilitychange", recordVisibility);
  }, [recordEvent, timelineLoaded]);

  // Record the mission start once per mission: the ref guard survives
  // StrictMode remounts and only re-fires when the mission itself changes.
  useEffect(() => {
    if (missionStartedRef.current === activeMissionId) return;
    missionStartedRef.current = activeMissionId;
    void postLearningEvent("mission_started", (MISSION_CONCEPTS[activeMissionId] ?? ["loops"])[0], { missionId: activeMissionId });
  }, [activeMissionId]);

  function startNewAttempt() {
    const nextSessionId = crypto.randomUUID();
    setSessionId(nextSessionId);
    setTimeline([]);
    setTimelineError("");
  }

  function changeLanguage(nextLanguage: CodeExecutionRequest["language"]) {
    setLanguage(nextLanguage);
    if (nextLanguage === "python") preloadPython();
    if (learnerId) {
      try { writeArenaLanguage(learnerId, nextLanguage); } catch { /* preference is best-effort */ }
    }
    let restoredDraft = false;
    if (learnerId) {
      try {
        const draft = readCodeDraft(learnerId, activeMissionId, nextLanguage);
        if (draft !== null && draft !== missionDetail.starterCode[nextLanguage]) {
          setSourceCode(draft);
          restoredDraft = true;
        }
      } catch {
        // Draft restore is best-effort; starter code below still applies.
      }
    }
    if (!restoredDraft) setSourceCode(missionDetail.starterCode[nextLanguage]);
    setDraftSaved(restoredDraft);
    setExecution(null);
    setSubmission(null);
    setVivaQuestions([]);
    setVivaAnswers({});
    setVivaEvaluations([]);
    setVivaUnderstandingScore(null); setVivaMasteryCounted(null);
    setVivaMessage("");
    setErrorCode(undefined);
    setMessage(restoredDraft
      ? "Draft restored. Run or submit when ready."
      : nextLanguage === "python"
        ? "Python is ready."
        : "JavaScript is ready.");
  }

  function changeSourceCode(value: string) {
    setSourceCode(value);
    if (learnerId) {
      try {
        writeCodeDraft(learnerId, activeMissionId, language, value);
        setDraftSaved(value !== missionDetail.starterCode[language]);
      } catch {
        // Autosave is best-effort; editing must never break on storage errors.
      }
    }
    setExecution(null);
    setSubmission(null);
    setErrorCode(undefined);
    setMessage("Code changed. Run or submit the updated solution.");
    setVivaQuestions([]);
    setVivaAnswers({});
    setVivaEvaluations([]);
    setVivaUnderstandingScore(null); setVivaMasteryCounted(null);
    setVivaMessage("");
  }

  function resetToStarter() {
    if (learnerId) {
      try { clearCodeDraft(learnerId, activeMissionId, language); } catch { /* best-effort */ }
    }
    setDraftSaved(false);
    setSourceCode(missionDetail.starterCode[language]);
    setExecution(null);
    setSubmission(null);
    setErrorCode(undefined);
    setMessage("Back to the starter code. Your saved draft for this language was cleared.");
  }

  function changeEditorSettings(next: EditorSettings) {
    setEditorSettings(next);
    if (learnerId) {
      try { writeEditorSettings(learnerId, next); } catch { /* preference is best-effort */ }
    }
  }

  function recordCompletionIfPassed(passed: number, total: number) {
    if (!learnerId || total === 0) return;
    const passedThreshold = passed / total >= 0.6;
    // Spaced repetition: a real pass schedules/advances concept reviews;
    // failing a due review resets it to tomorrow. Local records only.
    try { recordReviewEvent(learnerId, MISSION_CONCEPTS[activeMissionId] ?? ["loops"], passedThreshold); } catch { /* best-effort */ }
    // Attempt history (F13): every real submit is recorded locally with
    // the highest hint level opened for this mission.
    try {
      recordAttempt(learnerId, {
        missionId: activeMissionId,
        at: new Date().toISOString(),
        language,
        passed,
        total,
        hintLevel: highestHintLevel(learnerId, activeMissionId),
      });
    } catch { /* best-effort */ }
    if (!passedThreshold) return;
    try { markMissionCompleted(learnerId, activeMissionId); } catch { /* best-effort */ }
  }

  async function requestTrace() {
    if (language !== "python") return;
    recordEvent("run", { trace: true });
    setPending(true);
    setTrace(null);
    setTraceError("");
    const firstRun = getPyodideStatus() !== "ready";
    setPythonLoading(firstRun);
    setMessage(firstRun ? "Loading Python…" : "Tracing your Python step by step…");
    try {
      const result = await tracePython(sourceCode, activeMissionId);
      if ("error" in result) {
        setTraceError(result.error);
        setMessage("Trace could not run. See the trace note below.");
      } else {
        setTrace({ result: result.trace, source: sourceCode });
        setMessage(`Traced ${result.trace.sampleCall} in ${result.trace.steps.length} steps.`);
      }
    } finally {
      setPythonLoading(false);
      setPending(false);
    }
  }

  async function requestExecution(action: "run" | "submit" | "hostile") {
    if (executionPending.current) return;
    executionPending.current = true;
    try {
      await requestExecutionOnce(action);
    } finally {
      executionPending.current = false;
    }
  }

  async function requestExecutionOnce(action: "run" | "submit" | "hostile") {
    const isSubmission = action !== "run";
    if (isSubmission && learnerId) {
      // Real practice time for this mission slice (capped in the store),
      // then restart the clock so re-submits only add their own slice.
      try { setPracticeSeconds(recordPracticeSeconds(learnerId, practiceSecondsBetween(practiceStartedAtRef.current, Date.now()))); } catch { /* best-effort */ }
      practiceStartedAtRef.current = Date.now();
    }
    recordEvent(action === "run" ? "run" : "submit", action === "hostile" ? { hostileInput: true } : undefined);
    const submittedSource = action === "hostile"
      ? language === "python" ? "while True:\n    pass" : "while (true) {}"
      : sourceCode;
    if (isSubmission) {
      setVivaQuestions([]);
      setVivaAnswers({});
      setVivaEvaluations([]);
      setVivaUnderstandingScore(null); setVivaMasteryCounted(null);
      setVivaMessage("");
    }
    setPending(true);
    setExecution(null);
    setSubmission(null);
    setTraceError("");
    setErrorCode(undefined);
    if (language === "python") {
      const firstRun = getPyodideStatus() !== "ready";
      setPythonLoading(firstRun);
      setMessage(firstRun ? "Loading Python…" : action === "submit" ? "Running hidden tests…" : "Running Python…");
      try {
        const pythonSampleCall = action === "run" ? sampleCallLabel(activeMissionId, missionDetail.functionName.python) : null;
        const nonce = submitNonce();
        const pythonSource = action === "submit"
          ? `${submittedSource}\n${isCountDownMission ? buildCountDownHarness("python", nonce) : buildMissionHarness(activeMissionId, "python", nonce)}`
          : action === "run"
            ? buildSampleRunProgram(submittedSource, activeMissionId, "python", missionDetail.functionName.python) ?? submittedSource
            : submittedSource;
        const result = await runPython(pythonSource, 12_000, action === "run" ? stdin : "");
        if ("error" in result) {
          const isTimeout = result.error.toLowerCase().includes("12-second");
          setErrorCode(isTimeout ? "PYODIDE_TIMEOUT" : "PYODIDE_UNAVAILABLE");
          setMessage(result.error.replace(/line (\d+)/g, (m, n) => Number(n) > submittedSource.split("\n").length ? "your code" : m) + (isTimeout ? " Press Run again to retry." : ""));
          return;
        }

        if (action === "submit") {
          const hiddenTests = isCountDownMission
            ? parseCountDownTestOutput(result.output, nonce)
            : parseMissionTestOutput(result.output, activeMissionId, nonce);
          if (!hiddenTests) {
            setErrorCode("INVALID_PYTHON_OUTPUT");
            setMessage(`The Python runtime finished, but the hidden-test output was not valid. Check that ${missionDetail.functionName.python} returns the expected result and try again.`);
            return;
          }
          const mastery = updateMissionMasteryFromSubmission(localPythonMastery.current, hiddenTests.passed / hiddenTests.total >= 0.6, new Date(), MISSION_CONCEPTS[activeMissionId] ?? ["loops"]);
          try {
            saveLocalMastery(mastery);
          } catch (saveError) {
            setTimelineError(saveError instanceof Error ? saveError.message : "Mastery could not be saved.");
          }
          setSubmission({ ...hiddenTests, mastery });
          recordCompletionIfPassed(hiddenTests.passed, hiddenTests.total);
          const passedThreshold = hiddenTests.passed / hiddenTests.total >= 0.6;
          const firstError = hiddenTests.cases.find((testCase) => testCase.error)?.error;
          setMessage(`${hiddenTests.passed} of ${hiddenTests.total} hidden tests passed.${firstError ? ` Your code raised ${firstError} on a hidden test.` : ""}${passedThreshold ? " Nice work." : " Pass at least 3 hidden tests to unlock the explanation questions."}`);
          if (passedThreshold) {
            const viva = isCountDownMission ? prepareVivaForSubmit(submittedSource) : prepareGenericVivaForSubmit(submittedSource);
            setVivaQuestions(viva.questions);
            setVivaMessage(viva.message);
          }
        } else {
          const sample = pythonSampleCall ? parseSampleRunOutput(result.output, pythonSampleCall) : null;
          if (sample?.error) {
            setErrorCode("SAMPLE_CALL_ERROR");
            setExecution({ status: "completed", output: sample.output, provider: "pyodide-local" });
            setMessage(sample.error);
          } else if (sample) {
            setExecution({ status: "completed", output: stripInternalMarkers([sample.output, formatSampleResult(sample) + sampleMismatchNote(activeMissionId, sample)].filter(Boolean).join("\n")), provider: "pyodide-local" });
            setMessage(`Python ran. ${formatSampleResult(sample)}`);
          } else {
            setExecution({ status: "completed", output: stripInternalMarkers(result.output), provider: "pyodide-local" });
            setMessage(result.output.length > 0 ? "Python ran." : "Python ran with no output.");
          }
        }
      } finally {
        setPythonLoading(false);
        setPending(false);
      }
      return;
    }
    if (language === "javascript") {
      setMessage(action === "run" ? "Running JavaScript…" : action === "hostile" ? "Running hostile input with a 12-second timeout…" : "Running hidden tests…");
      try {
        const javascriptSampleCall = action === "run" ? sampleCallLabel(activeMissionId, missionDetail.functionName.javascript) : null;
        const nonce = submitNonce();
        const javascriptSource = action === "submit"
          ? `${submittedSource}\n${isCountDownMission ? buildCountDownHarness("javascript", nonce) : buildMissionHarness(activeMissionId, "javascript", nonce)}`
          : action === "run"
            ? buildSampleRunProgram(submittedSource, activeMissionId, "javascript", missionDetail.functionName.javascript) ?? submittedSource
            : submittedSource;
        const result = await runJavaScript(javascriptSource, 12_000, action === "run" ? stdin : "");
        if ("error" in result) {
          const isTimeout = result.error.toLowerCase().includes("12-second");
          setErrorCode(isTimeout ? "JAVASCRIPT_TIMEOUT" : "JAVASCRIPT_WORKER_ERROR");
          setMessage(result.error);
          return;
        }

        if (action === "submit") {
          const hiddenTests = isCountDownMission
            ? parseCountDownTestOutput(result.output, nonce)
            : parseMissionTestOutput(result.output, activeMissionId, nonce);
          if (!hiddenTests) {
            setErrorCode("INVALID_JAVASCRIPT_OUTPUT");
            setMessage(`The JavaScript worker finished, but the hidden-test output was not valid. Check that ${missionDetail.functionName.javascript} returns the expected result and try again.`);
            return;
          }
          const passedThreshold = hiddenTests.passed / hiddenTests.total >= 0.6;
          const mastery = updateMissionMasteryFromSubmission(localPythonMastery.current, passedThreshold, new Date(), MISSION_CONCEPTS[activeMissionId] ?? ["loops"]);
          try {
            saveLocalMastery(mastery);
          } catch (saveError) {
            setTimelineError(saveError instanceof Error ? saveError.message : "Mastery could not be saved.");
          }
          setSubmission({ ...hiddenTests, mastery });
          recordCompletionIfPassed(hiddenTests.passed, hiddenTests.total);
          const firstError = hiddenTests.cases.find((testCase) => testCase.error)?.error;
          setMessage(`${hiddenTests.passed} of ${hiddenTests.total} hidden tests passed.${firstError ? ` Your code raised ${firstError} on a hidden test.` : ""}${passedThreshold ? " Nice work." : " Pass at least 3 hidden tests to unlock the explanation questions."}`);
          if (passedThreshold) {
            const viva = isCountDownMission ? prepareVivaForSubmit(submittedSource) : prepareGenericVivaForSubmit(submittedSource);
            setVivaQuestions(viva.questions);
            setVivaMessage(viva.message);
          }
        } else {
          const sample = javascriptSampleCall ? parseSampleRunOutput(result.output, javascriptSampleCall) : null;
          if (sample?.error) {
            setErrorCode("SAMPLE_CALL_ERROR");
            setExecution({ status: "completed", output: sample.output, provider: "javascript-local" });
            setMessage(sample.error);
          } else if (sample) {
            setExecution({ status: "completed", output: stripInternalMarkers([sample.output, formatSampleResult(sample) + sampleMismatchNote(activeMissionId, sample)].filter(Boolean).join("\n")), provider: "javascript-local" });
            setMessage(`JavaScript ran. ${formatSampleResult(sample)}`);
          } else {
            setExecution({ status: "completed", output: stripInternalMarkers(result.output), provider: "javascript-local" });
            setMessage(result.output.length > 0 ? "JavaScript ran." : "JavaScript ran with no output.");
          }
        }
      } finally {
        setPending(false);
      }
      return;
    }
    setMessage(action === "run" ? "Checking provider…" : action === "hostile" ? "Sending hostile input with a 12-second timeout…" : "Checking provider for hidden tests…");
    try {
      const response = await fetch(isSubmission ? "/api/code/submit" : "/api/code/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, sourceCode: submittedSource, ...(isSubmission ? { missionId: activeMissionId } : { stdin }) }),
        signal: AbortSignal.timeout(20_000),
      });

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        setErrorCode("INVALID_API_RESPONSE");
        setMessage("The execution API returned an unreadable response.");
        return;
      }

      if (!response.ok) {
        const code = isApiFailure(payload) ? payload.error.code : undefined;
        setErrorCode(code ?? `HTTP_${response.status}`);
        setMessage(isApiFailure(payload)
          ? describeFailure(code, payload.error.message)
          : `The execution API returned HTTP ${response.status}.`);
        return;
      }

      const candidate = payload as { ok?: unknown; data?: unknown } | null;
      if (isSubmission) {
        if (!candidate || candidate.ok !== true || !isCodeSubmissionResponse(candidate.data)) {
          setErrorCode("INVALID_API_RESPONSE");
          setMessage("The submission API response did not match its contract.");
          return;
        }
        setSubmission(candidate.data);
        recordCompletionIfPassed(candidate.data.passed, candidate.data.total);
        const remoteFirstError = candidate.data.cases.find((testCase) => testCase.error)?.error;
        setMessage(`${candidate.data.passed} of ${candidate.data.total} hidden tests passed.${remoteFirstError ? ` Your code raised ${remoteFirstError} on a hidden test.` : ""}${candidate.data.total > 0 && candidate.data.passed / candidate.data.total >= 0.6 ? " Nice work." : ""}`);
        if (action === "submit" && candidate.data.total > 0 && candidate.data.passed / candidate.data.total >= 0.6) {
          const viva = isCountDownMission ? prepareVivaForSubmit(submittedSource) : prepareGenericVivaForSubmit(submittedSource);
          setVivaQuestions(viva.questions);
          setVivaMessage(viva.message);
        }
        return;
      }

      if (!candidate || candidate.ok !== true || !isCodeExecutionResult(candidate.data)) {
        setErrorCode("INVALID_API_RESPONSE");
        setMessage("The execution API response did not match its contract.");
        return;
      }

      setExecution(candidate.data);
      setMessage(describeResult(candidate.data));
    } catch (error) {
      if (error instanceof DOMException && error.name === "TimeoutError") {
        setErrorCode("CLIENT_TIMEOUT");
        setMessage("Timed out waiting for the execution API. Check the provider status and try again.");
      } else {
        setErrorCode("NETWORK_ERROR");
        setMessage("Could not reach the execution API. Check your connection and try again.");
      }
    } finally {
      setPending(false);
    }
  }

  async function evaluateViva(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((vivaQuestions.length !== 2 && vivaQuestions.length !== 3) || vivaQuestions.some((question) => !vivaAnswers[question.id]?.trim()) || !learnerId) return;
    setPending(true);
    setVivaMessage("Evaluating your explanations…");
    setVivaEvaluations([]);
    setVivaUnderstandingScore(null); setVivaMasteryCounted(null);
    try {
      const evaluations = evaluateVivaAnswers(sourceCode, vivaQuestions.map((question) => ({
        questionId: question.id,
        answer: vivaAnswers[question.id],
      })));
      const current = readLocalMasteryRecord(learnerId);
      const alreadyCounted = hasLocalVivaAttempt(learnerId, activeMissionId);
      const update = updateVivaMastery(current.mastery, evaluations, new Date(), alreadyCounted, MISSION_CONCEPTS[activeMissionId] ?? ["loops"]);
      writeLocalMasteryRecord(learnerId, { ...current, mastery: update.mastery });
      if (!alreadyCounted) countLocalVivaAttempt(learnerId, activeMissionId);
      try { recordReviewEvent(learnerId, MISSION_CONCEPTS[activeMissionId] ?? ["loops"], true); } catch { /* best-effort */ }
      localPythonMastery.current = update.mastery;
      setVivaEvaluations(evaluations);
      setVivaUnderstandingScore(update.understandingScore);
      setVivaMasteryCounted(update.masteryCounted);
      void postLearningEvent("viva_completed", (MISSION_CONCEPTS[activeMissionId] ?? ["loops"])[0], {
        missionId: activeMissionId,
        understandingScore: Math.round(update.understandingScore * 100) / 100,
      });
      setVivaMessage(update.masteryCounted
        ? "Viva complete — mastery updated."
        : "Viva complete — mastery was already counted for this mission.");
    } catch (error) {
      setVivaMessage(error instanceof Error ? error.message : "Your explanations could not be evaluated.");
    } finally {
      setPending(false);
    }
  }

  const hasError = errorCode !== undefined;
  // Raw local-run error text for the plain-language explainer. The raw
  // error stays visible in the message/output above; the explainer
  // only adds meaning underneath. Remote/API failures are not code
  // errors, so only local Python/JS error text is explained.
  const rawRunError = (() => {
    // TypeScript runs remotely: API/provider failures are not code
    // errors, but a hidden-test case error is the learner's own error.
    if (language === "typescript") return submission?.cases.find((testCase) => testCase.error)?.error ?? "";
    const candidates = [traceError, execution?.stderr ?? "", submission?.cases.find((testCase) => testCase.error)?.error ?? "", hasError ? message : ""];
    for (const candidate of candidates) {
      if (candidate && explainError(candidate, language)) return candidate;
    }
    return hasError && (errorCode === "PYODIDE_UNAVAILABLE" || errorCode === "JAVASCRIPT_WORKER_ERROR" || errorCode === "SAMPLE_CALL_ERROR") ? message : traceError;
  })();

  return <div className="space-y-5">
    <div className="overflow-hidden rounded-[22px] border border-brand/20 bg-[var(--panel)] shadow-[0_22px_80px_rgba(0,0,0,.24)] before:block before:h-px before:bg-gradient-to-r before:from-transparent before:via-brand/70 before:to-transparent">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3"><span className="flex items-center gap-1.5" aria-hidden="true"><i className="size-2 rounded-full bg-[#ff6b62]" /><i className="size-2 rounded-full bg-[#f4bd4f]" /><i className="size-2 rounded-full bg-[#55c86a]" /></span><span className="text-xs font-bold text-white/85">solution</span><span className="text-xs text-white/40">/</span><code className="rounded-md bg-white/5 px-2 py-1 font-mono text-[11px] font-semibold text-brand">{missionDetail.functionName[language]}</code><label htmlFor="language" className="sr-only">Editor language</label><select id="language" value={language} disabled={pending} onChange={(event) => changeLanguage(event.target.value as CodeExecutionRequest["language"])} className="rounded-lg border border-white/10 bg-[#18262e] px-2.5 py-2.5 text-xs font-semibold text-white/80 disabled:opacity-60"><option value="javascript">JavaScript</option><option value="python">Python</option></select><label htmlFor="editor-font-size" className="sr-only">Editor font size</label><select id="editor-font-size" aria-label="Editor font size" value={editorSettings.fontSize} onChange={(event) => changeEditorSettings({ ...editorSettings, fontSize: Number(event.target.value) })} className="rounded-lg border border-white/10 bg-[#18262e] px-2 py-2.5 text-xs font-semibold text-white/80"><option value={12}>12px</option><option value={13}>13px</option><option value={14}>14px</option><option value={16}>16px</option></select><label htmlFor="editor-theme" className="sr-only">Editor theme</label><select id="editor-theme" aria-label="Editor theme" value={editorSettings.theme} onChange={(event) => changeEditorSettings({ ...editorSettings, theme: event.target.value as EditorSettings["theme"] })} className="rounded-lg border border-white/10 bg-[#18262e] px-2 py-2.5 text-xs font-semibold text-white/80"><option value="vs-dark">Dark</option><option value="vs">Light</option><option value="hc-black">High contrast</option></select><label htmlFor="editor-tab-size" className="sr-only">Editor tab size</label><select id="editor-tab-size" aria-label="Editor tab size" value={editorSettings.tabSize} onChange={(event) => changeEditorSettings({ ...editorSettings, tabSize: Number(event.target.value) })} className="rounded-lg border border-white/10 bg-[#18262e] px-2 py-2.5 text-xs font-semibold text-white/80"><option value={2}>Tab 2</option><option value={4}>Tab 4</option></select></div>
      <div className="flex flex-wrap items-center gap-2"><span title="Run status" className="inline-flex items-center gap-1.5 text-[11px] text-[#e8bd64]"><Settings2 size={13} /> {"Ready"}</span><MagneticButton><button type="button" onClick={() => void requestExecution("run")} disabled={pending} className={`relative inline-flex items-center gap-1.5 overflow-hidden rounded-lg bg-brand px-3 py-2.5 text-xs font-bold text-[#171411] hover:bg-brand-dark disabled:opacity-60 ${pending ? "animate-pulse" : ""}`}>{pending && <span className="absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-white/35 animate-[shimmer_1.2s_infinite]" />}<Play size={13} fill="currentColor" /> {pending ? (pythonLoading ? "Loading Python…" : "Running") : "Run"}</button></MagneticButton><button type="button" onClick={() => void requestExecution("submit")} disabled={pending} className="inline-flex items-center gap-1.5 rounded-lg border border-brand/40 px-3 py-2.5 text-xs font-bold text-brand hover:bg-brand/10 disabled:opacity-60"><Send size={13} /> Submit</button>{language === "python" && <button type="button" onClick={() => void requestTrace()} disabled={pending} aria-label="Trace Python step by step" className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2.5 text-xs font-semibold text-white/75 hover:border-brand/50 hover:text-brand disabled:opacity-60"><Footprints size={13} /> Trace</button>}<button type="button" onClick={() => void requestExecution("hostile")} disabled={pending} className="inline-flex rounded-lg border border-white/15 px-3 py-2.5 text-xs font-semibold text-white/65 hover:border-brand/50 hover:text-brand disabled:opacity-60">Try hostile input</button>{draftSaved && <button type="button" onClick={resetToStarter} disabled={pending} className="inline-flex rounded-lg border border-white/15 px-3 py-2.5 text-xs font-semibold text-white/65 hover:border-brand/50 hover:text-brand disabled:opacity-60">Reset to starter</button>}</div>
    </div>
    <div className="h-[390px] bg-[#10161a]">
      <Monaco height="390px" theme={editorSettings.theme} language={language} value={sourceCode} onChange={(value) => changeSourceCode(value ?? "")} onMount={onEditorMount} options={{ minimap: { enabled: false }, readOnly: pending, fontSize: editorSettings.fontSize, tabSize: editorSettings.tabSize, scrollBeyondLastLine: false, padding: { top: 16 }, automaticLayout: true, wordWrap: "on", lineNumbersMinChars: 3 }} />
    </div>
    <div className="grid gap-0 border-t border-white/10 md:grid-cols-[0.8fr_1.2fr]">
      <label className="border-b border-white/10 p-4 md:border-b-0 md:border-r"> <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/45">Standard input</span><textarea value={stdin} onChange={(event) => setStdin(event.target.value)} rows={2} placeholder="Optional input — Python input() and JavaScript input() read one line at a time" className="mt-2 w-full resize-y bg-transparent font-mono text-xs leading-5 text-white/85 outline-none placeholder:text-white/30" /></label>
      <div className="p-4"><div className="flex items-center justify-between gap-2"><span className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/45">Run result</span><span className="text-[10px] text-white/35">{execution ? `${execution.durationMs ?? "—"} ms` : pending ? "Running…" : "Not run yet"}</span></div>
        <p role={hasError ? "alert" : "status"} aria-live="polite" className="mt-2 text-xs leading-5 text-[#e8bd64]">{message}{errorCode && errorCode !== "PYODIDE_UNAVAILABLE" ? <span className="ml-1 text-white/45">({errorCode})</span> : null}</p>
        {submission && <div aria-label="Hidden test results" className="mt-3">
          <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/45">Hidden tests</span><span className={`text-[11px] font-bold ${submission.verdict === "passed" ? "text-[#9ae0c8]" : "text-white/75"}`}>{submission.passed} of {submission.total} passed</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" role="presentation"><div className={`h-full rounded-full transition-all ${submission.verdict === "passed" ? "bg-[#55c86a]" : "bg-gradient-to-r from-brand-dark to-brand"}`} style={{ width: `${(submission.passed / submission.total) * 100}%` }} /></div>
          <div className="mt-3 flex flex-wrap gap-2">
          {submission.cases.map((testCase, index) => <motion.span key={testCase.caseId} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 220, damping: 18, delay: index * 0.07 }} className={`rounded-full border px-2.5 py-1.5 text-xs font-bold ${testCase.passed ? "border-[#338f75]/50 bg-[#174b40] text-[#9ae0c8]" : "border-[#b35c53]/50 bg-[#542c2a] text-[#ffb3aa]"}`}>{testCase.passed ? <Check size={11} className="mr-1 inline" /> : null}Case {index + 1}: {testCase.passed ? "Pass" : <details className="ml-1 inline"><summary className="inline cursor-pointer">Fail</summary><span className="ml-2 font-normal">{testCase.error ? `Your code raised: ${testCase.error}` : `Expected output differs for ${testCase.caseId}.`}</span></details>}</motion.span>)}
          </div>
        </div>}
        {vivaQuestions.length > 0 && <section aria-labelledby="viva-heading" className="mt-5 border-t border-white/10 pt-4">
          <h3 id="viva-heading" className="text-sm font-bold text-white/90">Now explain your solution</h3>
          <p className="mt-1 text-[11px] leading-5 text-white/55">{vivaQuestions.length === 3 ? "Questions are based on the identifiers and loop in your submitted code. " : vivaQuestions[0]?.id === "base-case" ? "Your solution calls itself, so these questions focus on the base case and the recursive step. " : "Questions are based on what your function returns and collects. "}</p>
          <form onSubmit={(formEvent) => void evaluateViva(formEvent)} className="mt-3 space-y-4">
            {vivaQuestions.map((question, index) => {
              const evaluation = vivaEvaluations.find((item) => item.questionId === question.id);
              return <div key={question.id} className="rounded-xl border-l-2 border-brand bg-white/[.025] p-3">
                <label htmlFor={`viva-answer-${question.id}`} className="block text-xs font-semibold leading-5 text-white/85">{index + 1}. {question.prompt}</label>
                <textarea
                  id={`viva-answer-${question.id}`}
                  value={vivaAnswers[question.id] ?? ""}
                  onChange={(changeEvent) => setVivaAnswers((current) => ({ ...current, [question.id]: changeEvent.target.value }))}
                  maxLength={2_000}
                  rows={2}
                  disabled={pending || vivaEvaluations.length > 0}
                  required
                  className="mt-2 w-full rounded-lg border border-white/15 bg-[#18262e] px-3 py-2 text-xs leading-5 text-white/85 outline-none focus:border-brand disabled:opacity-70"
                />
                {vivaEvaluations.length === 0 && <VoiceVivaButton disabled={pending} onTranscript={(text) => setVivaAnswers((current) => ({ ...current, [question.id]: current[question.id]?.trim() ? `${current[question.id].trim()} ${text}` : text }))} />}
                {evaluation && <p className="mt-2 rounded-lg bg-brand/[.07] px-3 py-2 text-xs leading-5 text-white/75"><strong><AnimatedNumber value={evaluation.score * 100} suffix="%" /> · Feedback:</strong> {evaluation.feedback}</p>}
              </div>;
            })}
            {vivaEvaluations.length === 0 && <button type="submit" disabled={pending || vivaQuestions.some((question) => !vivaAnswers[question.id]?.trim())} className="rounded-lg bg-brand px-3 py-2.5 text-xs font-bold text-[#171411] hover:bg-brand-dark disabled:opacity-50">Evaluate explanations</button>}
          </form>
          {vivaEvaluations.length > 0 && <button type="button" onClick={() => { setVivaAnswers({}); setVivaEvaluations([]); setVivaUnderstandingScore(null); setVivaMasteryCounted(null); setVivaMessage("Answers cleared — explain the solution again. Mastery was already counted for this mission, so it will not change."); }} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2.5 text-xs font-semibold text-white/75 hover:border-brand">Answer again</button>}
          {vivaMessage && <p role="status" aria-live="polite" className="mt-3 text-xs leading-5 text-[#e8bd64]">{vivaMessage}</p>}
          {vivaUnderstandingScore !== null && <p className="mt-2 text-xs font-semibold text-white/75">Understanding score: {Math.round(vivaUnderstandingScore * 100)}% · {vivaMasteryCounted ? `${conceptTitle((MISSION_CONCEPTS[activeMissionId] ?? ["loops"])[0])} mastery updated` : "mastery already counted for this mission, not updated again"}</p>}
        </section>}
        {vivaQuestions.length === 0 && vivaMessage && <p role="status" className="mt-3 text-xs leading-5 text-[#e8bd64]">{vivaMessage}</p>}
        <CodeCheck source={sourceCode} language={language} functionName={missionDetail.functionName[language]} />
        {rawRunError && <ErrorExplanation rawError={rawRunError} language={language} />}
        <HintLadder missionId={activeMissionId} learnerId={learnerId} />
        {traceError && <p role="alert" className="mt-3 text-xs leading-5 text-[#ffb3aa]">{traceError}</p>}
        {trace && language === "python" && <TracePanel trace={trace.result} source={trace.source} stale={trace.source !== sourceCode} />}
        {execution?.output !== undefined && (execution.output.length > 0
          ? <pre aria-label="Program output" className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap rounded-lg bg-black/20 p-3 text-xs text-white/80">{execution.output}</pre>
          : <p className="mt-2 text-xs text-white/50">No output.</p>)}
        {execution && execution.output === undefined && (hasExecutionOutput(execution)
          ? <div className="mt-2 max-h-28 overflow-auto rounded-lg bg-black/20 p-3 text-xs">
            <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/45">stdout</div>
            <pre aria-label="Program stdout" className="whitespace-pre-wrap text-white/80">{execution.stdout}</pre>
            <div className="mt-2 border-t border-white/10 pt-2 text-[10px] font-bold uppercase tracking-[0.12em] text-white/45">stderr</div>
            <pre aria-label="Program stderr" className="whitespace-pre-wrap text-[#ffb0a6]">{execution.stderr}</pre>
          </div>
          : <p className="mt-2 text-xs text-white/50">No output.</p>)}
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#10161a] px-4 py-2 text-[10px] uppercase tracking-[.12em] text-white/35"><span>{sourceCode.length.toLocaleString()} chars</span>{practiceSeconds >= 60 && <span className="text-white/50">{Math.floor(practiceSeconds / 60)} min practice</span>}<span>{language}</span>{draftSaved && <span className="text-[#9ae0c8]">Draft saved</span>}<span className="text-[#e8bd64]">{"Ready"}</span></div>
    </div>
    {timelineError && <p role="status" className="rounded-xl border border-[#725b36] bg-[#292318] px-4 py-3 text-xs text-[#e8d4ad]">{timelineError}</p>}
    <SessionReplay key={sessionId} sessionId={sessionId || "loading"} events={timeline} onStartNewAttempt={startNewAttempt} />
  </div>;
}
