"use client";

import { useEffect, useState } from "react";
import { Footprints, Lightbulb } from "lucide-react";
import {
  getMissionHints,
  hintTextForLevel,
  HINT_LEVEL_LABELS,
  type HintLevel,
} from "@/features/code-execution/mission-hints";
import { highestHintLevel, recordHintLevel } from "@/features/assessments/hint-usage";

const NEXT_BUTTON_LABEL: Record<number, string> = {
  0: "Show a hint",
  1: "Bigger hint",
  2: "Worked example",
};

/**
 * Mission-authored hint ladder: three levels revealed one at a time.
 * Distinct from the notes-grounded mentor panel — the heading and
 * copy say these hints are written for this mission. The highest
 * level opened is recorded locally and shown back honestly, with no
 * penalty attached.
 */
export function HintLadder({ missionId, learnerId }: { missionId: string; learnerId: string }) {
  const ladder = getMissionHints(missionId);
  const [revealed, setRevealed] = useState(0);
  const [recorded, setRecorded] = useState<HintLevel | null>(null);

  useEffect(() => {
    setRevealed(0);
    setRecorded(null);
    if (!learnerId) return;
    try {
      setRecorded(highestHintLevel(learnerId, missionId));
    } catch {
      // Hint record is best-effort; the ladder still works without it.
    }
  }, [missionId, learnerId]);

  if (!ladder) return null;

  function revealNext() {
    const next = Math.min(revealed + 1, 3) as HintLevel;
    setRevealed(next);
    if (learnerId) {
      try {
        setRecorded(recordHintLevel(learnerId, missionId, next));
      } catch {
        // Best-effort record; revealing the hint must not fail on storage.
      }
    }
  }

  const shownRecord = recorded !== null && recorded > revealed ? recorded : revealed > 0 ? (revealed as HintLevel) : recorded;

  return (
    <section aria-labelledby="hint-ladder-heading" className="mt-5 border-t border-white/10 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="hint-ladder-heading" className="flex items-center gap-1.5 text-sm font-bold text-white/90">
          <Footprints size={14} className="text-brand" /> Mission hints
        </h3>
        {shownRecord !== null && shownRecord > 0 && (
          <span className="text-[11px] font-semibold text-white/50">Hints used: level {shownRecord} of 3</span>
        )}
      </div>
      <p className="mt-1 text-[11px] leading-5 text-white/55">
        Written for this mission, revealed one level at a time. The study-hint mentor below is separate — it searches the lesson notes.
      </p>
      {revealed > 0 && (
        <ol className="mt-3 space-y-2">
          {([1, 2, 3] as HintLevel[]).slice(0, revealed).map((level) => (
            <li key={level} className="rounded-xl border-l-2 border-brand bg-white/[.025] px-3 py-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-brand">{HINT_LEVEL_LABELS[level]}</span>
              <p className="mt-1 text-xs leading-5 text-white/80">{hintTextForLevel(ladder, level)}</p>
            </li>
          ))}
        </ol>
      )}
      {revealed < 3 ? (
        <button
          type="button"
          onClick={revealNext}
          aria-label={`${NEXT_BUTTON_LABEL[revealed]} for this mission (level ${revealed + 1} of 3)`}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-brand/40 px-3 py-2.5 text-xs font-bold text-brand hover:bg-brand/10"
        >
          <Lightbulb size={13} /> {NEXT_BUTTON_LABEL[revealed]}
        </button>
      ) : (
        <p role="status" className="mt-3 text-xs leading-5 text-white/55">
          That is the full ladder for this mission. Try writing the approach in your own words before coding it.
        </p>
      )}
    </section>
  );
}
