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
            {conceptTitle(item.conceptId)} · {Math.min(95, Math.round(item.probability * 100))}% estimate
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
