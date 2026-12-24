// Pyodide 0.26.4 is pinned so deployments do not silently change runtimes.
// This release supports the classic worker/importScripts API used here.
const PYODIDE_VERSION = "0.26.4";
const PYODIDE_BASE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

importScripts("https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js");

let runtimePromise = loadPyodide({ indexURL: PYODIDE_BASE_URL });

runtimePromise
  .then(() => self.postMessage({ type: "ready" }))
  .catch((caught) => {
    const error = caught instanceof Error ? caught.message : String(caught);
    self.postMessage({ type: "runtime-error", error });
  });

const MAX_WORKER_OUTPUT_CHARS = 64 * 1024;

self.onmessage = async (event) => {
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

    const pyodide = await runtimePromise;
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
};
