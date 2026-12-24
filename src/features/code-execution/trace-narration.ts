import type { TraceStep } from "@/features/code-execution/trace";

/**
 * Plain-language narration for one trace step, derived deterministically
 * from the step data and the learner's own source line — no LLM, nothing
 * leaves the browser. Simple English with a Hinglish-friendly tone, so a
 * beginner can follow "ab kya hua" (what just happened) at every step.
 */
export function narrateTraceStep(input: {
  step: TraceStep;
  previous: TraceStep | null;
  sourceLine: string;
  isLast: boolean;
  returnValue: string | null;
}): string {
  const { step, previous, sourceLine, isLast, returnValue } = input;
  const line = sourceLine.trim();

  const changed: string[] = [];
  const added: string[] = [];
  for (const [name, value] of Object.entries(step.variables)) {
    const before = previous?.variables[name];
    if (before === undefined) added.push(`${name} = ${value}`);
    else if (before !== value) changed.push(`${name} badla: ${before} se ${value} ho gaya`);
  }

  if (/^return\b/.test(line)) {
    return returnValue !== null
      ? `Function ne jawab wapas bheja: ${returnValue}. Yahi final answer hai.`
      : "Function yahan se jawab wapas bhej raha hai (return).";
  }
  if (/^for\b/.test(line)) {
    const detail = changed.length > 0 ? ` ${changed.join(", ")}.` : added.length > 0 ? ` ${added.join(", ")}.` : "";
    return /\brange\s*\(/.test(line)
      ? `Loop ki ek aur baari (round) chali.${detail} Range ek-ek karke values deta hai — values khatam, loop khatam.`
      : `Loop ki ek aur baari (round) chali.${detail} List ki agli value lekar ye dohrata rahega.`;
  }
  if (/^while\b/.test(line)) {
    const detail = changed.length > 0 ? ` ${changed.join(", ")}.` : added.length > 0 ? ` ${added.join(", ")}.` : "";
    return `Loop ki ek aur baari (round) chali.${detail} Jab tak condition sahi hai, ye dohrata rahega.`;
  }
  if (/^(if|elif|else)\b/.test(line)) {
    return "Yahan decision ho raha hai — condition check karke program ek raasta chunega.";
  }
  if (/\.append\(|\.push\(/.test(line)) {
    const detail = changed.length > 0 ? ` Ab ${changed.join(", ")}.` : "";
    return `List me ek nayi value jodi gayi.${detail}`;
  }
  if (added.length > 0 && changed.length === 0) {
    return `Naya variable bana: ${added.join(", ")}. Ab program ise yaad rakhega.`;
  }
  if (changed.length > 0) {
    return `${changed.join(", ")}. Purani value gayi, nayi value save ho gayi.`;
  }
  if (isLast && returnValue !== null) {
    return `Program khatam. Final jawab: ${returnValue}.`;
  }
  if (!previous) {
    return "Program yahan se shuru hua. Pehli line chalne wali hai.";
  }
  return "Ye line chali, koi variable nahi badla. Program agli line par badha.";
}

/** Narrations for every step, in order. */
export function narrateTrace(
  steps: readonly TraceStep[],
  source: string,
  returnValue: string | null,
): string[] {
  const lines = source.split("\n");
  return steps.map((step, index) => narrateTraceStep({
    step,
    previous: index > 0 ? steps[index - 1] : null,
    sourceLine: lines[step.line - 1] ?? "",
    isLast: index === steps.length - 1,
    returnValue,
  }));
}
