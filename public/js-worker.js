self.fetch = undefined;
self.XMLHttpRequest = undefined;
self.WebSocket = undefined;
self.EventSource = undefined;
self.importScripts = undefined;
self.indexedDB = undefined;
self.caches = undefined;
self.Worker = undefined;
self.SharedWorker = undefined;

const MAX_WORKER_OUTPUT_CHARS = 64 * 1024;

self.onmessage = async (event) => {
  const { id, code, stdin } = event.data ?? {};
  if (typeof id !== "number" || typeof code !== "string") {
    self.postMessage({ id, ok: false, error: "The JavaScript worker received an invalid request." });
    return;
  }

  const output = [];
  let outputChars = 0;
  let outputTruncated = false;
  // Console output is unbounded by default: a loop that logs a huge string
  // would otherwise build an enormous message back to the main thread.
  // Capture up to 64 KiB, then stop and say so instead of growing forever.
  const pushLine = (line) => {
    if (outputTruncated) return;
    if (outputChars + line.length > MAX_WORKER_OUTPUT_CHARS) {
      output.push(line.slice(0, Math.max(0, MAX_WORKER_OUTPUT_CHARS - outputChars)));
      output.push("[Output truncated at 64 KiB.]");
      outputTruncated = true;
      return;
    }
    output.push(line);
    outputChars += line.length + 1;
  };
  const stringify = (value) => {
    if (typeof value === "string") return value;
    try {
      const json = JSON.stringify(value);
      return json === undefined ? String(value) : json;
    } catch {
      return String(value);
    }
  };
  const capturedConsole = {
    log: (...values) => pushLine(values.map(stringify).join(" ")),
    info: (...values) => pushLine(values.map(stringify).join(" ")),
    warn: (...values) => pushLine(values.map(stringify).join(" ")),
    error: (...values) => pushLine(values.map(stringify).join(" ")),
    clear: () => {
      output.splice(0, output.length);
      outputChars = 0;
      outputTruncated = false;
    },
  };

  // Standard input from the arena's stdin box: `stdin` is the whole text,
  // `input()` returns one line at a time ("" once exhausted), like Python.
  const stdinText = typeof stdin === "string" ? stdin : "";
  const stdinLines = stdinText.length > 0 ? stdinText.split("\n") : [];
  let stdinIndex = 0;
  const input = () => (stdinIndex < stdinLines.length ? stdinLines[stdinIndex++] : "");

  try {
    // Shadow worker/network constructors so student code cannot spawn a
    // nested Worker/Blob that regains fetch, and await async code so
    // output after an await is not lost. Same-realm execution is still
    // not a true security boundary (see audit P0 on hidden tests).
    const run = new Function(
      "console", "stdin", "input",
      "Worker", "SharedWorker", "fetch", "XMLHttpRequest", "WebSocket",
      "EventSource", "importScripts", "indexedDB", "caches", "self", "globalThis",
      `"use strict"; return (async () => {\n${code}\n})();`,
    );
    await run(
      capturedConsole, stdinText, input,
      undefined, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, undefined, undefined, undefined,
    );
    self.postMessage({ id, ok: true, output: output.join("\n") });
  } catch (error) {
    self.postMessage({ id, ok: false, output: output.join("\n"), error: error instanceof Error ? error.message : String(error) });
  }
};
