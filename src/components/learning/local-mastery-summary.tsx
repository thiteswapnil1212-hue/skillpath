"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { conceptTitle, LEARNING_MISSIONS } from "@/data/learning";
import { getOrCreateBrowserLearnerId, isDemoSampleMastery, readLocalMasteryRecord } from "@/features/assessments/local-mastery-store";
import type { ConceptMastery } from "@/types/domain";
/** Local check-in/mission estimates, same record as workspace/parent report. */
export function LocalMasterySummary() {
  const [mastery, setMastery] = useState<ConceptMastery[]>([]);
  useEffect(() => {
    try {
      const record = readLocalMasteryRecord(getOrCreateBrowserLearnerId());
      setMastery(isDemoSampleMastery(record.mastery) ? [] : record.mastery);
    } catch { setMastery([]); }
  }, []);
  if (mastery.length === 0) return null;
  const weakest = [...mastery].sort((a, b) => a.probability - b.probability)[0];
  const mission = LEARNING_MISSIONS.find((item) => item.conceptId === weakest.conceptId);
  return (
    <section aria-label="Your saved concept estimates" className="mb-6 rounded-2xl border border-brand/30 bg-brand/[.06] p-5">
      <h2 className="text-base font-bold text-white">Your saved check-in estimates</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {[...mastery].sort((a,b)=>b.probability-a.probability).map((item) => (
          <li key={item.conceptId} className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/75">
            {conceptTitle(item.conceptId)} · {Math.round(item.probability * 100)}% estimate
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-white/65">
        Recommended next: practise <strong className="text-white">{conceptTitle(weakest.conceptId)}</strong>
        {mission ? <> — <Link className="font-bold text-brand underline" href={`/arena?mission=${mission.id}`}>{mission.title}</Link></> : null}
        {" "}or <Link className="font-bold text-brand underline" href={`/learn/${weakest.conceptId}`}>read the note</Link>.
      </p>
    </section>
  );
}

/** Next-step card driven by the canonical local record (not server). */
export function LearnNextStep() {
  const [state, setState] = useState<"loading" | "none" | "done">("loading");
  const [weakest, setWeakest] = useState<string | null>(null);
  useEffect(() => {
    try {
      const record = readLocalMasteryRecord(getOrCreateBrowserLearnerId());
      const real = isDemoSampleMastery(record.mastery) ? [] : record.mastery;
      if (real.length === 0 && !record.assessmentResult) { setState("none"); return; }
      setWeakest([...real].sort((a, b) => a.probability - b.probability)[0]?.conceptId ?? null);
      setState("done");
    } catch { setState("none"); }
  }, []);
  if (state === "loading") return null;
  if (state === "none") {
    return (
      <section className="rounded-2xl border border-white/10 bg-white/[.025] p-6">
        <p className="eyebrow text-brand">Your next step</p>
        <h2 className="mt-4 text-2xl font-semibold tracking-[-.04em] text-white">Start with a check-in.</h2>
        <p className="mt-3 text-sm leading-6 text-white/50">Your first saved result will unlock a recommendation shaped around your progress.</p>
        <Link href="/assessment" className="cta-shine mt-6 inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-[#171411] transition hover:bg-brand-dark">Take the check-in</Link>
      </section>
    );
  }
  const mission = weakest ? LEARNING_MISSIONS.find((item) => item.conceptId === weakest) : undefined;
  return (
    <section className="rounded-2xl border border-brand/30 bg-white/[.025] p-6">
      <p className="eyebrow text-brand">Recommended next</p>
      <h2 className="mt-4 text-2xl font-semibold tracking-[-.04em] text-white">Practise {weakest ? conceptTitle(weakest) : "your weakest concept"}.</h2>
      <p className="mt-3 text-sm leading-6 text-white/50">Based on your saved check-in estimates in this browser — no need to redo the check-in.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        {mission && <Link href={`/arena?mission=${mission.id}`} className="cta-shine inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-[#171411] transition hover:bg-brand-dark">{mission.title}</Link>}
        {weakest && <Link href={`/learn/${weakest}`} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-white/80 hover:border-brand">Read the note</Link>}
      </div>
    </section>
  );
}
