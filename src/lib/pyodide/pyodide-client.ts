"use client";

import { buildTraceProgram, parseTraceOutput, traceSampleCall, type TraceResult } from "@/features/code-execution/trace";

export type PyodideStatus = "idle" | "loading" | "ready";

type WorkerResponse = {
  id: number;
  ok: boolean;
  output?: string;
  error?: string;
};

type WorkerStatusMessage =
  | { type: "ready" }
  | { type: "runtime-error"; error: string };

type PendingRun = {
  resolve: (result: { output: string } | { error: string }) => void;
  loadTimer: ReturnType<typeof setTimeout>;
  timeoutMs: number;
  timer?: ReturnType<typeof setTimeout>;
};

const RUNTIME_LOAD_TIMEOUT_MS = 60_000;

/** Defensive cap for worker output: the worker caps itself, but a cached
 * older worker could still return an unbounded string. */
export const MAX_PYTHON_OUTPUT_CHARS = 64 * 1024;

export function truncatePythonOutput(output: string): string {
  if (output.length <= MAX_PYTHON_OUTPUT_CHARS) return output;
  return output.slice(0, MAX_PYTHON_OUTPUT_CHARS) + "\n[Output truncated at 64 KiB.]";
}

let worker: Worker | null = null;
let status: PyodideStatus = "idle";
let nextRequestId = 1;
const pendingRuns = new Map<number, PendingRun>();

function resolvePendingWithError(error: string) {
  for (const [id, pending] of pendingRuns) {
    clearTimeout(pending.loadTimer);
    clearTimeout(pending.timer);
    pending.resolve({ error });
    pendingRuns.delete(id);
  }
}

function disposeWorker(error: string) {
  worker?.terminate();
  worker = null;
  status = "idle";
  resolvePendingWithError(error);
}

function handleWorkerMessage(event: MessageEvent<WorkerResponse>) {
  const message = event.data as WorkerResponse | WorkerStatusMessage;
  if ("type" in message && message.type === "ready") {
    status = "ready";
    for (const [id, pending] of pendingRuns) {
      clearTimeout(pending.loadTimer);
      pending.timer = setTimeout(() => {
        if (!pendingRuns.has(id)) return;
        disposeWorker("The Python program exceeded the 12-second execution limit.");
      }, pending.timeoutMs);
    }
    return;
  }
  if ("type" in message && message.type === "runtime-error") {
    disposeWorker(`The local Python runtime could not load: ${message.error}`);
    return;
  }
  if (!message || typeof message.id !== "number") return;

  const pending = pendingRuns.get(message.id);
  if (!pending) return;
  pendingRuns.delete(message.id);
  clearTimeout(pending.loadTimer);
  clearTimeout(pending.timer);
  status = "ready";

  if (message.ok) {
    pending.resolve({ output: truncatePythonOutput(typeof message.output === "string" ? message.output : "") });
  } else {
    pending.resolve({ error: message.error || "The Python program failed." });
  }
}

function getWorker() {
  if (worker) return worker;
  if (typeof Worker === "undefined") {
    throw new Error("This browser does not support local Python execution.");
  }

  const nextWorker = new Worker("/pyodide-worker.js");
  nextWorker.onmessage = handleWorkerMessage;
  nextWorker.onerror = () => disposeWorker("The local Python runtime could not be loaded.");
  worker = nextWorker;
  status = "loading";
  return nextWorker;
}

export function getStatus(): PyodideStatus {
  return status;
}

/**
 * Starts loading the Python runtime in the background (F57) so the first
 * Run does not pay the full multi-MB download. Safe to call repeatedly and
 * on browsers without Worker support; failures surface on the first real
 * run exactly as before.
 */
export function preloadPython(): void {
  if (status !== "idle") return;
  try { getWorker(); } catch { /* first run reports the real error */ }
}

export function runPython(code: string, timeoutMs = 12_000, stdin = ""): Promise<{ output: string } | { error: string }> {
  return new Promise((resolve) => {
    let activeWorker: Worker;
    try {
      activeWorker = getWorker();
    } catch (caught) {
      resolve({ error: caught instanceof Error ? caught.message : "The local Python runtime is unavailable." });
      return;
    }

    const id = nextRequestId++;
    const loadTimer = setTimeout(() => {
      if (!pendingRuns.has(id)) return;
      disposeWorker("The Python runtime took too long to load. Check the browser connection and try again.");
    }, status === "ready" ? 0 : RUNTIME_LOAD_TIMEOUT_MS);
    pendingRuns.set(id, { resolve, loadTimer, timeoutMs });

    if (status === "ready") {
      clearTimeout(loadTimer);
      pendingRuns.get(id)!.timer = setTimeout(() => {
        if (!pendingRuns.has(id)) return;
        disposeWorker("The Python program exceeded the 12-second execution limit.");
      }, timeoutMs);
    }

    try {
      activeWorker.postMessage({ id, code, stdin });
    } catch {
      disposeWorker("The local Python runtime could not receive the program.");
    }
  });
}

/**
 * Trace the learner's Python function with the mission's public sample
 * call. Runs entirely in the Pyodide worker; the source never leaves
 * the browser. Returns the shaped trace, or a plain error message.
 */
export async function tracePython(
  source: string,
  missionId: string,
  timeoutMs = 12_000,
): Promise<{ trace: TraceResult } | { error: string }> {
  const sampleCall = traceSampleCall(missionId);
  if (!sampleCall) {
    return { error: "Tracing is not available for this mission yet." };
  }
  const result = await runPython(buildTraceProgram(source, sampleCall), timeoutMs);
  if ("error" in result) {
    // The learner's own top-level code raised before the harness ran.
    const lastLine = result.error.trim().split("\n").filter(Boolean).pop() ?? result.error;
    return { error: `Your code raised an error before tracing could start: ${lastLine}` };
  }
  const trace = parseTraceOutput(result.output, sampleCall);
  if (!trace) {
    return { error: "The trace could not be read. Check that your function is defined and try again." };
  }
  return { trace };
}
