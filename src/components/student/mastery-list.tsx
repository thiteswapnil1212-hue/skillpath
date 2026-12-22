"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Clock3, Sparkles } from "lucide-react";
import { CONCEPT_GRAPH, recommendNextMission } from "@/features/adaptive-learning";
import { LEARNING_MISSIONS, ARENA_MISSION_DETAILS, conceptTitle } from "@/data/learning";
import { LEARNING_CONFIG } from "@/config/learning";
import { readLocalMasteryRecord, writeLocalMasteryRecord } from "@/features/assessments/local-mastery-store";
import { SectionCard } from "@/components/ui/section-card";
import type { ConceptId, ConceptMastery } from "@/types/domain";

// Sample progress for the demo learner, seeded into this browser only when
// the demo workspace has no saved mastery yet. Never written for real learners.
const DEMO_LEARNER_MASTERY: ConceptMastery[] = [
  { conceptId: "variables", probability: 0.85, updatedAt: "2026-12-09T00:00:00.000Z" },
  { conceptId: "conditionals", probability: 0.68, updatedAt: "2026-12-09T00:00:00.000Z" },
  { conceptId: "loops", probability: 0.72, updatedAt: "2026-12-09T00:00:00.000Z" },
  { conceptId: "arrays", probability: 0.58, updatedAt: "2026-12-09T00:00:00.000Z" },
  { conceptId: "functions", probability: 0.42, updatedAt: "2026-12-09T00:00:00.000Z" },
  { conceptId: "array-iteration", probability: 0.3, updatedAt: "2026-12-09T00:00:00.000Z" },
];

export function MasteryList({ learnerId, demoMode = false }: { learnerId: string; demoMode?: boolean }) {
  const [mastery, setMastery] = useState<ConceptMastery[]>([]);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const record = readLocalMasteryRecord(learnerId);
        if (demoMode && record.mastery.length === 0) {
          writeLocalMasteryRecord(learnerId, { mastery: DEMO_LEARNER_MASTERY });
          setMastery(DEMO_LEARNER_MASTERY);
        } else {
          setMastery(record.mastery);
        }
      } catch (error) {
        setLoadError(error instanceof Error ? error.message : "Saved browser mastery could not be loaded.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [learnerId, demoMode]);

  const byId = new Map(mastery.map((item) => [item.conceptId, item]));
  const missionMastery = useMemo(() => Object.fromEntries(mastery.map((item) => [item.conceptId, item.probability])) as Record<ConceptId, number>, [mastery]);
  const recommendation = mastery.length > 0
    ? recommendNextMission(LEARNING_MISSIONS, missionMastery, LEARNING_CONFIG.masteryThreshold)
    : null;
  const nextMission = recommendation?.kind === "mission" ? recommendation.mission : null;
  const allMastered = recommendation?.kind === "all-mastered";
  const completedMissions = LEARNING_MISSIONS.filter((mission) => (byId.get(mission.conceptId)?.probability ?? 0) >= LEARNING_CONFIG.masteryThreshold);
  return (
    <SectionCard>
      <div><h2 className="text-lg font-bold text-ink">Concept mastery</h2><p className="mt-1 text-xs leading-5 text-muted">Saved estimates from completed checks and assignments.</p></div>
      {demoMode && <div className="mt-4 rounded-xl border border-brand/25 bg-brand/[.06] p-4">
        <p className="text-xs font-bold text-brand">Demo learner · Sample progress</p>
        <p className="mt-1 text-xs leading-5 text-muted">This is sample data so you can explore the workspace without signing up. It lives only in this browser — your real progress stays separate.</p>
        {completedMissions.length > 0 && <p className="mt-2 text-xs leading-5 text-muted">Completed missions: {completedMissions.map((mission) => mission.title).join(", ")}.</p>}
      </div>}
      {loadError && <p role="alert" className="mt-4 text-xs text-[#ffb3aa]">{loadError}</p>}
      {mastery.length === 0 ? <div className="mt-5 rounded-2xl border border-dashed border-[var(--line)] bg-[var(--panel-raised)] p-5 text-sm leading-6 text-muted">No mastery data has been recorded yet. <Link href="/assessment" className="font-bold text-brand underline underline-offset-4 hover:text-brand-dark">Take the 12-question check-in</Link> to measure your six concepts, then <Link href="/arena" className="font-bold text-brand underline underline-offset-4 hover:text-brand-dark">try your first mission</Link>.</div> : <div className="mt-5 space-y-4">
        {CONCEPT_GRAPH.map((concept) => {
          const saved = byId.get(concept.id);
          const percent = saved ? Math.round(saved.probability * 100) : null;
          return <div key={concept.id} className="group rounded-xl px-2 py-2 transition hover:bg-white/[.03]">
            <div className="mb-1.5 flex items-baseline justify-between gap-3"><span className="text-sm font-semibold text-ink">{concept.title}</span><span className="text-xs font-bold text-muted">{percent === null ? "Not measured" : `${percent}%`} {percent !== null && <span className="ml-1 text-brand/70">{percent >= 65 ? "↗" : "→"}</span>}</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--line)]" role="progressbar" aria-label={`${concept.title} mastery`} aria-valuenow={percent ?? undefined} aria-valuetext={percent === null ? "Not measured" : `${percent}%`} aria-valuemin={0} aria-valuemax={100}><motion.div className={`h-full rounded-full ${percent !== null && percent >= 65 ? "bg-brand" : "bg-[#d7aa4d]"}`} initial={{ width: 0 }} animate={{ width: `${percent ?? 0}%` }} transition={{ type: "spring", stiffness: 120, damping: 20, delay: concept.id.length * 0.02 }} /></div>
          </div>;
        })}
      </div>}
      {nextMission && <div className="mt-5 rounded-xl border border-brand/25 bg-brand/[.06] p-4">
        <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[.12em] text-brand"><Sparkles size={13} /> Suggested mission</p>
        <h3 className="mt-2 text-sm font-bold text-ink">{nextMission.title}</h3>
        <p className="mt-1 text-xs leading-5 text-muted">{nextMission.description}</p>
        <p className="mt-2 inline-flex items-center gap-1 text-[10px] text-muted"><Clock3 size={12} /> {nextMission.estimatedMinutes} min · {conceptTitle(nextMission.conceptId)} · lowest mastery with unlocked prerequisites</p>
        <Link href={nextMission.id in ARENA_MISSION_DETAILS ? `/arena?mission=${nextMission.id}` : "/arena"} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand hover:text-brand-dark">Open practice space <ArrowRight size={14} /></Link>
      </div>}
      {allMastered && <div className="mt-5 rounded-xl border border-brand/25 bg-brand/[.06] p-4">
        <p className="text-sm font-bold text-ink">All six concepts are at the mastery bar.</p>
        <p className="mt-1 text-xs leading-5 text-muted">Revisit any arena mission to keep the estimates honest — they fade without practice.</p>
      </div>}
      <p className="mt-5 border-t border-[var(--line)] pt-4 text-xs leading-5 text-muted">Values update after check-ins in this browser and completed assignments.</p>
      <Link href="/assessment" className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-brand hover:text-brand-dark">Take a quick check-in <ArrowRight size={15} /></Link>
    </SectionCard>
  );
}
