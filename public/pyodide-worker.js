// Pyodide 0.26.4 is pinned so deployments do not silently change runtimes.
// This release supports the classic worker/importScripts API used here.
const PYODIDE_VERSION = "0.26.4";
const PYODIDE_BASE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

// The CDN script is loaded with importScripts, which cannot carry SRI;
// the exact version pin is the mitigation. First load needs network, so
// Python is not available offline.
importScripts("https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js");

let runtimePromise = null;
function ensureRuntime() {
  if (!runtimePromise) {
    runtimePromise = loadPyodide({ indexURL: PYODIDE_BASE_URL })
      .then((pyodide) => {
        // After load, student code gets no network/worker surface.
        self.fetch = undefined;
        self.XMLHttpRequest = undefined;
        self.WebSocket = undefined;
        self.EventSource = undefined;
        self.importScripts = undefined;
        self.Worker = undefined;
        self.SharedWorker = undefined;
        self.postMessage({ type: "ready" });
        return pyodide;
      })
      .catch((caught) => {
        // A failed load must not poison the worker forever.
        runtimePromise = null;
        const error = caught instanceof Error ? caught.message : String(caught);
        self.postMessage({ type: "runtime-error", error });
        throw caught;
      });
  }
  return runtimePromise;
}
ensureRuntime().catch(() => undefined);

const MAX_WORKER_OUTPUT_CHARS = 64 * 1024;

let runChain = Promise.resolve();
self.onmessage = (event) => {
  // Serialize runs: concurrent messages raced shared stdout/stdin.
  runChain = runChain.then(() => handleMessage(event)).catch(() => undefined);
};

async function handleMessage(event) {
  const message = event.data;
  const id = message && message.id;
  const code = message && message.code;
  const stdinText = message && typeof message.stdin === "string" ? message.stdin : "";
  let output = "";
  let errorOutput = "";
  let outputTruncated = false;

  // Same 64 KiB cap as the JavaScript worker: a print loop must not build
  // an enormous message back to the main thread or freeze the tab.
  const appendCapped = (current, text) => {
    if (outputTruncated) return current;
    if (current.length + text.length > MAX_WORKER_OUTPUT_CHARS) {
      outputTruncated = true;
      return current + text.slice(0, Math.max(0, MAX_WORKER_OUTPUT_CHARS - current.length)) + "\n[Output truncated at 64 KiB.]";
    }
    return current + text;
  };

  try {
    if (typeof id !== "number" || typeof code !== "string") {
      throw new Error("The Python worker received an invalid request.");
    }

    const pyodide = await ensureRuntime();
    pyodide.setStdout({ batched: (text) => { output = appendCapped(output, text + "\n"); } });
    pyodide.setStderr({ batched: (text) => { errorOutput = appendCapped(errorOutput, text + "\n"); } });
    // Standard input from the arena's stdin box, one line per input() call;
    // returning null signals EOF so input() raises EOFError like a terminal.
    const stdinLines = stdinText.length > 0 ? stdinText.split("\n") : [];
    let stdinIndex = 0;
    pyodide.setStdin({ stdin: () => (stdinIndex < stdinLines.length ? stdinLines[stdinIndex++] + "\n" : null) });
    await pyodide.runPythonAsync(code);
    self.postMessage({ id, ok: true, output: output + errorOutput });
  } catch (caught) {
    const error = caught instanceof Error ? caught.message : String(caught);
    self.postMessage({ id, ok: false, output, error: errorOutput ? `${errorOutput}\n${error}` : error });
  }
}
