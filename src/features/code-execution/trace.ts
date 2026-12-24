/**
 * Code trace visualizer (Python, browser-only).
 *
 * The learner's own source runs inside the existing Pyodide worker with a
 * sys.settrace harness appended. Nothing is sent to a server. The sample
 * call for each mission comes from the public starter/example already
 * shown in the arena — never from hidden tests, so tracing cannot leak
 * hidden cases or answers.
 */

export interface TraceStep {
  /** 1-based line number in the learner's source. */
  line: number;
  /** Local variable snapshots as safe reprs, e.g. { total: "6" }. */
  variables: Record<string, string>;
}

export interface TraceResult {
  steps: TraceStep[];
  /** Printed output of the traced run (marker line removed). */
  output: string;
  /** repr of the sample call's return value, when it returned. */
  returnValue: string | null;
  /** True when the step cap stopped the trace early. */
  truncated: boolean;
  /** Plain-language error when the code raised, else null. */
  error: string | null;
  /** The public sample call that was traced, e.g. "count_down(3)". */
  sampleCall: string;
}

export const MAX_TRACE_STEPS = 200;
export const TRACE_MARKER = "__SKILLPATH_TRACE__";

/**
 * Public sample calls, one per mission, matching the starter code's own
 * print call. These are visible examples, not hidden test cases.
 */
export const TRACE_SAMPLE_CALLS: Record<string, string> = {
  "loop-count": "count_down(3)",
  "array-sum": "sum_array([1, 2, 3])",
  "reverse-string": "reverse_string(\"hello\")",
  "max-element": "max_element([3, 1, 4])",
  "palindrome-check": "is_palindrome(\"Racecar\")",
  "fizzbuzz": "fizz_buzz(5)",
  "factorial": "factorial(5)",
  "count-vowels": "count_vowels(\"hello\")",
  "second-largest": "second_largest([3, 1, 4])",
  "sort-array": "sort_array([3, 1, 2])",
  "store-a-score": "update_score(10, 5)",
  "choose-a-route": "route_for(3)",
  "array-basics": "first_and_last([1, 2, 3])",
  "function-helper": "greet(\"Asha\")",
  "array-walk": "count_above([1, 5, 3, 8], 4)",
  "swap-pair": "swap_pair(3, 7)",
  "celsius-to-fahrenheit": "celsius_to_fahrenheit(25)",
  "rectangle-area": "rectangle_area(4, 5)",
  "grade-band": "grade_for(95)",
  "leap-year": "is_leap_year(2024)",
  "sum-to-n": "sum_to(4)",
  "count-digits": "count_digits(907)",
  "count-occurrences": "count_occurrences([2, 5, 2, 2], 2)",
  "average-value": "average([2, 4, 6])",
  "unique-values": "unique_values([3, 1, 3, 2, 1])",
  "is-even": "is_even(4)",
  "max-of-three": "max_of_three(3, 9, 5)",
  "repeat-string": "repeat_text(\"ab\", 3)",
  "filter-positive": "positives([3, -1, 0, 5])",
  "running-total": "running_total([1, 2, 3])",
};

export function traceSampleCall(missionId: string): string | null {
  return TRACE_SAMPLE_CALLS[missionId] ?? null;
}

/**
 * Builds the Python program sent to the Pyodide worker: learner source
 * first (so line numbers match the editor), then the trace harness.
 * The harness only traces frames defined in the learner's source
 * (filename "<exec>") and caps steps and value lengths.
 */
export function buildTraceProgram(source: string, sampleCall: string): string {
  const trimmed = source.replace(/\s+$/, "");
  const sourceLineCount = trimmed.split("\n").length;
  const harness = [
    "",
    "import sys as _sp_sys, json as _sp_json",
    "_sp_steps = []",
    "_sp_truncated = [False]",
    "def _sp_safe_repr(value):",
    "    try:",
    "        text = repr(value)",
    "    except Exception:",
    "        text = '<unprintable>'",
    "    return text if len(text) <= 80 else text[:77] + '...'",
    "class _SpTraceLimit(Exception):",
    "    pass",
    "def _sp_tracer(frame, event, arg):",
    "    if frame.f_code.co_name.startswith('_sp_') or frame.f_lineno > " + String(sourceLineCount) + ":",
    "        return None",
    "    if event == 'line':",
    "        if len(_sp_steps) >= " + String(MAX_TRACE_STEPS) + ":",
    "            _sp_truncated[0] = True",
    "            raise _SpTraceLimit()",
    "        _sp_steps.append({",
    "            'line': frame.f_lineno,",
    "            'variables': {name: _sp_safe_repr(val) for name, val in frame.f_locals.items() if not name.startswith('_sp_') and not callable(val)},",
    "        })",
    "    return _sp_tracer",
    "_sp_result = {'steps': _sp_steps, 'returnValue': None, 'truncated': False, 'error': None}",
    "try:",
    "    _sp_sys.settrace(_sp_tracer)",
    "    try:",
    "        _sp_value = " + sampleCall,
    "        _sp_result['returnValue'] = _sp_safe_repr(_sp_value)",
    "    finally:",
    "        _sp_sys.settrace(None)",
    "except _SpTraceLimit:",
    "    _sp_result['truncated'] = True",
    "except Exception as _sp_exc:",
    "    _sp_result['error'] = type(_sp_exc).__name__ + ': ' + str(_sp_exc)",
    "_sp_result['truncated'] = _sp_result['truncated'] or _sp_truncated[0]",
    "print('" + TRACE_MARKER + "' + _sp_json.dumps(_sp_result))",
  ].join("\n");
  return trimmed + "\n" + harness + "\n";
}

function isTraceStep(value: unknown): value is TraceStep {
  if (!value || typeof value !== "object") return false;
  const step = value as Record<string, unknown>;
  if (typeof step.line !== "number" || !Number.isInteger(step.line) || step.line < 1) return false;
  if (!step.variables || typeof step.variables !== "object" || Array.isArray(step.variables)) return false;
  return Object.values(step.variables as Record<string, unknown>).every((item) => typeof item === "string");
}

/**
 * Pure shaping: split the worker output into program output and the trace
 * payload. Returns null when no valid trace payload is present (for
 * example the learner source itself raised before the harness ran).
 */
export function parseTraceOutput(output: string, sampleCall: string): TraceResult | null {
  const lines = output.split("\n");
  const markerIndex = lines.findIndex((line) => line.includes(TRACE_MARKER));
  if (markerIndex === -1) return null;
  let payload: unknown;
  try {
    payload = JSON.parse(lines[markerIndex].slice(lines[markerIndex].indexOf(TRACE_MARKER) + TRACE_MARKER.length));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  if (!Array.isArray(record.steps) || !record.steps.every(isTraceStep)) return null;
  const programOutput = lines.map((line,index)=>index===markerIndex?line.slice(0,line.indexOf(TRACE_MARKER)):line).filter((line)=>!line.includes("__SKILLPATH_")).join("\n").replace(/\n+$/, "");
  return {
    steps: (record.steps as TraceStep[]).slice(0, MAX_TRACE_STEPS),
    output: programOutput,
    returnValue: typeof record.returnValue === "string" ? record.returnValue : null,
    truncated: record.truncated === true,
    error: typeof record.error === "string" ? record.error : null,
    sampleCall,
  };
}
