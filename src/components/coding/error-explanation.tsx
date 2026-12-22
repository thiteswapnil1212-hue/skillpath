"use client";

import { useMemo } from "react";
import { CircleHelp } from "lucide-react";
import { explainError, type ExplainableLanguage } from "@/features/code-execution/error-explainer";

/**
 * Plain-language explanation under a raw local-run error. The raw
 * error itself stays visible above this panel — this only adds what
 * it means, the likely cause, and what to check. Unknown errors get
 * an honest "no simple explanation yet" instead of a guess.
 */
export function ErrorExplanation({ rawError, language }: { rawError: string; language: ExplainableLanguage }) {
  const explanation = useMemo(() => explainError(rawError, language), [rawError, language]);

  if (!rawError.trim()) return null;

  return (
    <section aria-labelledby="error-explanation-heading" className="mt-3 rounded-xl border border-[#725b36]/60 bg-[#292318]/60 px-3 py-3">
      <h3 id="error-explanation-heading" className="flex items-center gap-1.5 text-xs font-bold text-[#e8d4ad]">
        <CircleHelp size={13} className="shrink-0" />
        {explanation
          ? `What this error means${explanation.line ? ` (line ${explanation.line})` : ""}`
          : "What this error means"}
      </h3>
      {explanation ? (
        <div className="mt-2 space-y-2 text-xs leading-5 text-white/80">
          <p>
            <strong className="text-white/90">{explanation.kind}:</strong> {explanation.meaning}
          </p>
          <p>
            <span className="font-semibold text-white/90">Likely cause:</span> {explanation.likelyCause}
          </p>
          <div>
            <span className="font-semibold text-white/90">Check:</span>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              {explanation.check.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <p role="status" className="mt-2 text-xs leading-5 text-white/70">
          No simple explanation for this one yet. Read the raw error above — its last line usually names the problem and the line where it happened.
        </p>
      )}
    </section>
  );
}
