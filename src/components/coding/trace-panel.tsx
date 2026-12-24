"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { TraceResult } from "@/features/code-execution/trace";
import { narrateTrace } from "@/features/code-execution/trace-narration";

/**
 * Step-through view of a Python trace: current line highlighted,
 * variables table per step. All data comes from the learner's own
 * browser run — nothing here is fetched or seeded.
 */
export function TracePanel({ trace, source, stale = false }: { trace: TraceResult; source: string; stale?: boolean }) {
  const [stepIndex, setStepIndex] = useState(0);
  const total = trace.steps.length;

  useEffect(() => {
    setStepIndex(0);
  }, [trace]);

  if (total === 0) {
    return (
      <section aria-labelledby="trace-heading" className="mt-5 border-t border-white/10 pt-4">
        <h3 id="trace-heading" className="text-sm font-bold text-white/90">Trace {trace.sampleCall}</h3>
        <p role="status" className="mt-2 text-xs leading-5 text-[#e8bd64]">
          {trace.error
            ? `Your code raised an error: ${trace.error}`
            : "No steps were recorded. Check that your function runs for the sample call and try again."}
        </p>
      </section>
    );
  }

  const clamped = Math.min(stepIndex, total - 1);
  const step = trace.steps[clamped];
  const sourceLines = source.split("\n");
  const variableEntries = Object.entries(step.variables);

  return (
    <section aria-labelledby="trace-heading" className="mt-5 border-t border-white/10 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="trace-heading" className="text-sm font-bold text-white/90">Trace {trace.sampleCall}</h3>
        <span className="text-[11px] font-semibold text-white/50">Step {clamped + 1} of {total}</span>
      </div>
      <p className="mt-1 text-[11px] leading-5 text-white/55">
        Your Python ran step by step in this browser with the public sample call. Watch each line and how the variables change.
      </p>
      <p role="status" aria-live="polite" className="mt-2 rounded-lg border border-brand/30 bg-brand/[.06] px-3 py-2 text-xs leading-5 text-white/85">
        <strong className="text-brand">What just happened:</strong> {narrateTrace(trace.steps, source, trace.returnValue)[clamped]}
      </p>
      {stale && (
        <p role="status" className="mt-2 rounded-lg bg-brand/[.07] px-3 py-2 text-xs leading-5 text-[#e8bd64]">
          Code changed since this trace — the lines and steps below are the version you traced. Trace again to see the new code run.
        </p>
      )}

      <div className="mt-3 grid gap-3 md:grid-cols-[1.2fr_0.8fr]">
        <ol aria-label="Traced source lines" className="max-h-64 overflow-auto rounded-lg bg-black/25 p-2 font-mono text-xs leading-6">
          {sourceLines.map((line, index) => {
            const lineNumber = index + 1;
            const active = lineNumber === step.line;
            return (
              <li
                key={lineNumber}
                aria-current={active ? "step" : undefined}
                className={`flex gap-3 rounded px-2 ${active ? "bg-brand/20 text-white" : "text-white/60"}`}
              >
                <span className={`w-6 shrink-0 text-right ${active ? "font-bold text-brand" : "text-white/30"}`}>{lineNumber}</span>
                <span className="whitespace-pre">{line || " "}</span>
              </li>
            );
          })}
        </ol>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/45">Variables at this step</p>
          {variableEntries.length > 0 ? (
            <table className="mt-2 w-full text-left text-xs">
              <tbody>
                {variableEntries.map(([name, value]) => (
                  <tr key={name} className="border-b border-white/5">
                    <th scope="row" className="py-1.5 pr-3 font-mono font-semibold text-brand">{name}</th>
                    <td className="py-1.5 font-mono text-white/85">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-2 text-xs text-white/50">No variables yet on this line.</p>
          )}
          {clamped === total - 1 && trace.returnValue !== null && (
            <p role="status" className="mt-3 rounded-lg bg-brand/[.07] px-3 py-2 text-xs leading-5 text-white/80">
              {trace.sampleCall} returned <strong className="font-mono text-brand">{trace.returnValue}</strong>
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setStepIndex((current) => Math.max(0, current - 1))}
          disabled={clamped === 0}
          aria-label="Previous trace step"
          className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-2.5 text-xs font-semibold text-white/75 hover:border-brand/50 hover:text-brand disabled:opacity-40"
        >
          <ChevronLeft size={13} /> Back
        </button>
        <input
          type="range"
          min={0}
          max={total - 1}
          value={clamped}
          onChange={(event) => setStepIndex(Number(event.target.value))}
          aria-label="Trace step"
          className="min-w-32 flex-1 accent-[#e8b96a]"
        />
        <button
          type="button"
          onClick={() => setStepIndex((current) => Math.min(total - 1, current + 1))}
          disabled={clamped === total - 1}
          aria-label="Next trace step"
          className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-2.5 text-xs font-semibold text-white/75 hover:border-brand/50 hover:text-brand disabled:opacity-40"
        >
          Next <ChevronRight size={13} />
        </button>
      </div>

      {trace.truncated && (
        <p role="status" className="mt-3 text-xs leading-5 text-[#e8bd64]">
          Trace stopped at {total} steps — your code kept running past the trace limit, so later steps are not shown.
        </p>
      )}
      {trace.error && (
        <p role="alert" className="mt-3 text-xs leading-5 text-[#ffb3aa]">
          Your code raised an error during the trace: {trace.error}
        </p>
      )}
      {trace.output && (
        <div className="mt-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/45">Printed output</p>
          <pre aria-label="Trace printed output" className="mt-2 max-h-24 overflow-auto whitespace-pre-wrap rounded-lg bg-black/20 p-3 text-xs text-white/80">{trace.output}</pre>
        </div>
      )}
    </section>
  );
}
