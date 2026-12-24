import type { TraceStep } from "@/features/code-execution/trace";

/**
 * Plain-language narration for one trace step, derived deterministically
 * from the step data and the learner's own source line — no LLM, nothing
 * leaves the browser. Simple English, so a beginner can follow what just happened at every step.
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
    else if (before !== value) changed.push(`${name} changed: ${before} became ${value}`);
  }

  if (/^return\b/.test(line)) {
    return returnValue !== null
      ? `The function sent back its answer: ${returnValue}. That is the final answer.`
      : "The function sends its answer back from here (return).";
  }
  if (/^for\b/.test(line)) {
    const detail = changed.length > 0 ? ` ${changed.join(", ")}.` : added.length > 0 ? ` ${added.join(", ")}.` : "";
    return /\brange\s*\(/.test(line)
      ? `The loop ran one more round.${detail} Range gives values one by one — when the values end, the loop ends.`
      : `The loop ran one more round.${detail} It will keep repeating with the next value from the list.`;
  }
  if (/^while\b/.test(line)) {
    const detail = changed.length > 0 ? ` ${changed.join(", ")}.` : added.length > 0 ? ` ${added.join(", ")}.` : "";
    return `The loop ran one more round.${detail} It keeps repeating while the condition is true.`;
  }
  if (/^(if|elif|else)\b/.test(line)) {
    return "A decision happens here — the program checks the condition and picks a path.";
  }
  if (/\.append\(|\.push\(/.test(line)) {
    const detail = changed.length > 0 ? ` Now ${changed.join(", ")}.` : "";
    return `A new value was added to the list.${detail}`;
  }
  if (added.length > 0 && changed.length === 0) {
    return `A new variable was created: ${added.join(", ")}. The program will remember it now.`;
  }
  if (changed.length > 0) {
    return `${changed.join(", ")}. The old value is gone, the new value is saved.`;
  }
  if (isLast && returnValue !== null) {
    return `Program finished. Final answer: ${returnValue}.`;
  }
  if (!previous) {
    return "The program started here. The first line is about to run.";
  }
  return "This line ran and no variable changed. The program moved to the next line.";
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
