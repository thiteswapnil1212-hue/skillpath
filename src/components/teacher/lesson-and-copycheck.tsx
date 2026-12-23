"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ClipboardList, Printer, ScanSearch } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import { LEARNING_MISSIONS, conceptTitle } from "@/data/learning";
import notes from "@/data/concepts/notes.json";
import type { ConceptNote } from "@/features/rag/retrieve-concept";
import type { HeatCell } from "@/features/teacher-analytics/insights";
import { buildLessonPlan, similaritySignals } from "@/features/growth/helpers";

const NOTES = notes as ConceptNote[];

/**
 * One-click suggested lesson plan from the weakest heatmap concept, plus
 * a gentle copy-check signal. The plan is assembled from the existing
 * notes corpus and missions — a suggestion to edit, not a curriculum
 * claim. The copy signal never says "cheating": very similar code can
 * have innocent reasons, so the wording is "worth a look" only.
 */

const SAMPLE_SUBMISSIONS = [
  {
    label: "Sample submission A (demo data)",
    code: "def count_down(n):\n    result = []\n    while n >= 1:\n        result.append(n)\n        n = n - 1\n    return result",
  },
  {
    label: "Sample submission B (demo data)",
    code: "def count_down(n):\n    result = []\n    while n >= 1:\n        result.append(n)\n        n = n - 1\n    return result",
  },
  {
    label: "Sample submission C (demo data)",
    code: "def count_down(n):\n    values = list(range(n, 0, -1))\n    total = sum(values)\n    print(total)\n    return values",
  },
];

export function LessonAndCopyCheck({ heatmap, showSample }: { heatmap: HeatCell[]; showSample: boolean }) {
  const weakest = useMemo(() => {
    const withData = heatmap.filter((cell) => cell.percent !== null);
    if (withData.length === 0) return null;
    return [...withData].sort((a, b) => (a.percent ?? 100) - (b.percent ?? 100))[0];
  }, [heatmap]);

  const [planConcept, setPlanConcept] = useState<string | null>(null);
  const [pasteA, setPasteA] = useState("");
  const [pasteB, setPasteB] = useState("");
  const [pasteResult, setPasteResult] = useState<string | null>(null);

  const conceptId = planConcept ?? weakest?.conceptId ?? null;
  const plan = useMemo(() => {
    if (!conceptId) return null;
    const note = NOTES.find((item) => item.id === conceptId);
    return buildLessonPlan({
      conceptId,
      conceptTitle: conceptTitle(conceptId),
      noteExample: note?.example ?? null,
      noteMistakes: note?.commonMistakes ?? null,
      noteWhenToUse: note?.whenToUse ?? null,
      missionIdsForConcept: LEARNING_MISSIONS.filter((mission) => mission.conceptId === conceptId).map((mission) => mission.id),
    });
  }, [conceptId]);

  const sampleSignals = useMemo(() => similaritySignals(SAMPLE_SUBMISSIONS), []);

  function comparePasted() {
    if (!pasteA.trim() || !pasteB.trim()) {
      setPasteResult("Paste two submissions first — both boxes need code.");
      return;
    }
    const signals = similaritySignals([
      { label: "Submission 1", code: pasteA },
      { label: "Submission 2", code: pasteB },
    ]);
    setPasteResult(signals.length > 0
      ? `Very similar (${signals[0].similarityPercent}% of lines match) — worth a look and a conversation. This is not proof of copying.`
      : "No strong similarity signal. Short or starter-like code never triggers this check.");
  }

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <SectionCard>
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <ClipboardList size={17} className="text-brand" aria-hidden="true" />
          Suggested lesson plan
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          One click from the heatmap&apos;s weakest concept{showSample ? " (sample class shown)" : ""}. Assembled from SkillPath notes and missions — edit it freely, it is a suggestion, not a fixed curriculum.
        </p>
        {!weakest && !planConcept ? (
          <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm leading-6 text-muted">
            No recorded responses yet, so there is no weakest concept to plan from. Turn on the sample class above to preview, or wait for first submissions.
          </p>
        ) : plan ? (
          <div className="mt-4 space-y-3 text-sm leading-6 text-white/80">
            <p>
              Weakest right now: <strong className="text-ink">{conceptTitle(plan.conceptId)}</strong>
              {weakest && plan.conceptId === weakest.conceptId ? ` (${weakest.percent}% correct)` : ""}
            </p>
            <p><strong className="text-ink">Objective:</strong> {plan.objective}</p>
            {plan.workedExamples.length > 0 && (
              <div>
                <p className="font-bold text-ink">Worked examples from the notes</p>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-xs leading-5 text-muted">
                  {plan.workedExamples.map((example) => <li key={example.slice(0, 40)}>{example}</li>)}
                </ol>
              </div>
            )}
            {plan.practiceMissionIds.length > 0 && (
              <p>
                <strong className="text-ink">Practice missions:</strong>{" "}
                {plan.practiceMissionIds.map((missionId, index) => {
                  const mission = LEARNING_MISSIONS.find((item) => item.id === missionId);
                  return (
                    <span key={missionId}>
                      {index > 0 ? ", " : ""}
                      <Link href={`/arena?mission=${missionId}`} className="font-semibold text-brand hover:text-brand-dark">{mission?.title ?? missionId}</Link>
                    </span>
                  );
                })}
              </p>
            )}
            <p><strong className="text-ink">{plan.exitCheck}</strong></p>
            <div className="flex flex-wrap gap-2 print:hidden">
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-white/75 hover:border-brand">
                <Printer size={13} aria-hidden="true" /> Print plan
              </button>
              <label className="inline-flex items-center gap-1.5 text-xs text-muted">
                Plan for
                <select
                  aria-label="Concept for lesson plan"
                  value={plan.conceptId}
                  onChange={(event) => setPlanConcept(event.target.value)}
                  className="rounded-md border border-[var(--line)] bg-[var(--panel)] px-2 py-2 text-xs font-semibold text-ink"
                >
                  {heatmap.map((cell) => (
                    <option key={cell.conceptId} value={cell.conceptId}>{conceptTitle(cell.conceptId)}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        ) : null}
      </SectionCard>

      <SectionCard>
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <ScanSearch size={17} className="text-brand" aria-hidden="true" />
          Copy-check signal
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          Flags submissions whose lines are very similar (80%+) as &ldquo;worth a look&rdquo;. Similar code can be innocent — same lesson, same starter, pair work. This is never a cheating verdict.
        </p>
        {showSample ? (
          <div className="mt-4 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-[#e8bd64]">Sample demo data</p>
            {sampleSignals.length === 0 ? (
              <p className="text-sm text-muted">No similar pairs in the sample submissions.</p>
            ) : sampleSignals.map((signal) => (
              <p key={`${signal.aLabel}-${signal.bLabel}`} role="status" className="rounded-lg border border-[#6b5527] bg-[#29200f]/60 px-3 py-2.5 text-xs leading-5 text-[#e8bd64]">
                {signal.aLabel} is very similar to {signal.bLabel} ({signal.similarityPercent}% of lines match) — worth a look, not proof of copying.
              </p>
            ))}
          </div>
        ) : (
          <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm leading-6 text-muted">
            No submission code is available here yet — recorded code arrives with the database connection. Turn on the sample class to preview the signal, or paste two submissions below to compare them now.
          </p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-muted">Submission 1
            <textarea value={pasteA} onChange={(event) => setPasteA(event.target.value)} rows={5} aria-label="First submission code" placeholder="Paste code…" className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0b0d0f] px-3 py-2.5 font-mono text-xs text-ink outline-none focus:border-brand" />
          </label>
          <label className="text-xs text-muted">Submission 2
            <textarea value={pasteB} onChange={(event) => setPasteB(event.target.value)} rows={5} aria-label="Second submission code" placeholder="Paste code…" className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0b0d0f] px-3 py-2.5 font-mono text-xs text-ink outline-none focus:border-brand" />
          </label>
        </div>
        <button type="button" onClick={comparePasted} className="mt-3 rounded-lg border border-brand/50 px-3.5 py-2.5 text-xs font-bold text-brand hover:bg-brand/10">
          Compare these two
        </button>
        {pasteResult && <p role="status" aria-live="polite" className="mt-3 text-xs leading-5 text-[#e8bd64]">{pasteResult}</p>}
        <p className="mt-2 text-[11px] text-muted">Pasted code stays in this browser tab and is never uploaded.</p>
      </SectionCard>
    </div>
  );
}
