"use client";

import { useMemo } from "react";
import { CheckCircle2, Lightbulb } from "lucide-react";
import { detectCodeHints, type HintLanguage } from "@/features/code-execution/code-hints";

/**
 * Live local code check under the editor. Hints are detected from the
 * learner's current source in this browser only; the empty state is
 * honest about its limits.
 */
export function CodeCheck({ source, language, functionName }: { source: string; language: HintLanguage; functionName: string }) {
  const hints = useMemo(() => detectCodeHints(source, language, functionName), [source, language, functionName]);

  return (
    <section aria-labelledby="code-check-heading" className="mt-5 border-t border-white/10 pt-4">
      <h3 id="code-check-heading" className="flex items-center gap-1.5 text-sm font-bold text-white/90">
        <Lightbulb size={14} className="text-brand" /> Code check
      </h3>
      {hints.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {hints.map((hint) => (
            <li key={`${hint.id}-${hint.line}`} className="rounded-xl border-l-2 border-brand bg-white/[.025] px-3 py-2 text-xs leading-5 text-white/80">
              {hint.message}
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="mt-2 flex items-center gap-1.5 text-xs leading-5 text-white/55">
          <CheckCircle2 size={13} className="shrink-0 text-[#9ae0c8]" />
          No common mistakes spotted in your code right now. This check runs locally and only looks for a few known patterns — passing hidden tests is still the real proof.
        </p>
      )}
    </section>
  );
}
