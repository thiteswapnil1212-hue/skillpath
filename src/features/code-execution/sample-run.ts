/**
 * Sample call on Run (Python + JavaScript, browser-only).
 *
 * Pressing Run used to only define the learner's function and never call
 * it, so beginners saw "no output" and errors inside the function never
 * surfaced. Run now appends the mission's public sample call — the same
 * visible example the trace visualizer uses, never a hidden test — and
 * reports the return value separately from anything the code prints.
 */

export const SAMPLE_RUN_MARKER = "__SKILLPATH_SAMPLE__";

/**
 * Public sample arguments, one per mission, matching the starter code's
 * own example call (see TRACE_SAMPLE_CALLS). Visible examples only.
 */
export const SAMPLE_RUN_ARGS: Record<string, unknown[]> = {
  "loop-count": [3],
  "array-sum": [[1, 2, 3]],
  "reverse-string": ["hello"],
  "max-element": [[3, 1, 4]],
  "palindrome-check": ["Racecar"],
  "fizzbuzz": [5],
  "factorial": [5],
  "count-vowels": ["hello"],
  "second-largest": [[3, 1, 4]],
  "sort-array": [[3, 1, 2]],
  "store-a-score": [10, 5],
  "choose-a-route": [3],
  "array-basics": [[1, 2, 3]],
  "function-helper": ["Asha"],
  "array-walk": [[1, 5, 3, 8], 4],
  "swap-pair": [3, 7],
  "celsius-to-fahrenheit": [25],
  "rectangle-area": [4, 5],
  "grade-band": [95],
  "leap-year": [2024],
  "sum-to-n": [4],
  "count-digits": [907],
  "count-occurrences": [[2, 5, 2, 2], 2],
  "average-value": [[2, 4, 6]],
  "unique-values": [[3, 1, 3, 2, 1]],
  "is-even": [4],
  "max-of-three": [3, 9, 5],
  "repeat-string": ["ab", 3],
  "filter-positive": [[3, -1, 0, 5]],
  "running-total": [[1, 2, 3]],
};

export interface SampleRunResult {
  /** Program output with the sample marker line removed. */
  output: string;
  /** The public sample call, e.g. "count_down(3)" / "countDown(3)". */
  sampleCall: string;
  /** Formatted return value, or null when the call raised. */
  returnValue: string | null;
  /** Raw error "Type: message (line N)" when the call raised, else null. */
  error: string | null;
}

function formatArg(value: unknown): string {
  return JSON.stringify(value) ?? String(value);
}

export function sampleCallLabel(missionId: string, functionName: string): string | null {
  const args = SAMPLE_RUN_ARGS[missionId];
  if (!args) return null;
  return `${functionName}(${args.map(formatArg).join(", ")})`;
}

/**
 * Builds the program sent to the local worker: learner source first (so
 * line numbers match the editor), then a small harness that calls the
 * function with the public sample arguments and prints one marker line
 * with the return value or the raw error. Returns null when the mission
 * has no sample, so the caller runs the source unchanged.
 */
export function buildSampleRunProgram(
  source: string,
  missionId: string,
  language: "python" | "javascript",
  functionName: string,
): string | null {
  const args = SAMPLE_RUN_ARGS[missionId];
  if (!args) return null;
  const trimmed = source.replace(/\s+$/, "");

  if (language === "python") {
    const argsLiteral = JSON.stringify(args).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const harness = [
      "",
      "import json as _sp_json, traceback as _sp_tb",
      "try:",
      `    _sp_value = ${functionName}(*_sp_json.loads('${argsLiteral}'))`,
      "    _sp_text = repr(_sp_value)",
      "    if len(_sp_text) > 200: _sp_text = _sp_text[:197] + '...'",
      `    print("${SAMPLE_RUN_MARKER}" + _sp_json.dumps({"value": _sp_text}))`,
      "except Exception as _sp_exc:",
      "    _sp_line = None",
      "    for _sp_frame in _sp_tb.extract_tb(_sp_exc.__traceback__):",
      `        if _sp_frame.lineno <= ${trimmed.split("\n").length}: _sp_line = _sp_frame.lineno`,
      "    _sp_error = type(_sp_exc).__name__ + ': ' + str(_sp_exc)",
      "    if _sp_line: _sp_error += ' (line ' + str(_sp_line) + ')'",
      `    print("${SAMPLE_RUN_MARKER}" + _sp_json.dumps({"error": _sp_error[:300]}))`,
    ].join("\n");
    return `${trimmed}\n${harness}\n`;
  }

  const harness = [
    "",
    "try {",
    `  const __spValue = ${functionName}(...${JSON.stringify(args)});`,
    "  let __spText = __spValue === undefined ? \"undefined\" : JSON.stringify(__spValue);",
    "  if (__spText === undefined) __spText = String(__spValue);",
    "  if (__spText.length > 200) __spText = __spText.slice(0, 197) + \"...\";",
    `  console.log("${SAMPLE_RUN_MARKER}" + JSON.stringify({ value: __spText }));`,
    "} catch (__spError) {",
    "  const __spName = __spError instanceof Error ? __spError.name : \"Error\";",
    "  const __spMessage = __spError instanceof Error ? __spError.message : String(__spError);",
    `  console.log("${SAMPLE_RUN_MARKER}" + JSON.stringify({ error: (__spName + ": " + __spMessage).slice(0, 300) }));`,
    "}",
  ].join("\n");
  return `${trimmed}\n${harness}\n`;
}

/**
 * Pure shaping: split worker output into program output and the sample
 * payload. Returns null when no valid payload is present (for example
 * the learner's top-level code raised before the harness ran — that
 * error already surfaces through the worker error path).
 */
export function parseSampleRunOutput(output: string, sampleCall: string): SampleRunResult | null {
  const lines = output.split("\n");
  const markerIndex = lines.map((line, index) => (line.includes(SAMPLE_RUN_MARKER) ? index : -1)).filter((index) => index >= 0).pop();
  if (markerIndex === undefined) return null;
  let payload: unknown;
  try {
    payload = JSON.parse(lines[markerIndex].slice(lines[markerIndex].indexOf(SAMPLE_RUN_MARKER) + SAMPLE_RUN_MARKER.length));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const hasValue = typeof record.value === "string";
  const hasError = typeof record.error === "string";
  if (hasValue === hasError) return null;
  const programOutput = lines.map((line, index) => index === markerIndex ? line.slice(0, line.indexOf(SAMPLE_RUN_MARKER)) : line).filter((line) => !line.includes("__SKILLPATH_")).join("\n").replace(/\n+$/, "");
  return {
    output: programOutput,
    sampleCall,
    returnValue: hasValue ? (record.value as string) : null,
    error: hasError ? (record.error as string) : null,
  };
}

/** One labelled line for the run-result panel, separate from prints. */
export function formatSampleResult(result: SampleRunResult): string {
  if (result.error) return `Sample call ${result.sampleCall} raised an error (see above).`;
  const hint = result.returnValue === "None" || result.returnValue === "undefined"
    ? " — nothing was returned; check your function returns a value instead of only printing it."
    : "";
  return `Sample call: ${result.sampleCall} → ${result.returnValue}${hint}`;
}

export const SAMPLE_EXPECTED: Record<string,string> = {"loop-count":"[3, 2, 1]","array-sum":"6","reverse-string":"'olleh'","max-element":"4","palindrome-check":"True","fizzbuzz":"[1, 2, 'Fizz', 4, 'Buzz']","factorial":"120","count-vowels":"2","second-largest":"3","sort-array":"[1, 2, 3]"};
export function stripInternalMarkers(output:string):string{return output.split("\n").map(l=>{const i=l.indexOf("__SKILLPATH_");return i>=0?l.slice(0,i):l}).filter(Boolean).join("\n")}
export function sampleMismatchNote(missionId:string,result:SampleRunResult):string{const e=SAMPLE_EXPECTED[missionId];if(!e||result.error||!result.returnValue)return "";const norm=(x:string)=>x.replace(/"/g,"'").replace(/\s+/g,"");return norm(result.returnValue)===norm(e)?` Expected ${e} — matches.`:` Expected ${e}, but got ${result.returnValue}. Check the logic for this sample.`}
