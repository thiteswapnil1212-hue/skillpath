"use client";

import { useEffect, useMemo, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import type { Concept, ConceptId } from "@/types/domain";
import { isConceptEligible } from "@/features/adaptive-learning";
import { ARENA_MISSION_DETAILS, LEARNING_MISSIONS } from "@/data/learning";
import { getOrCreateBrowserLearnerId, isDemoSampleMastery, readLocalMasteryRecord } from "@/features/assessments/local-mastery-store";

type Point = { x: number; y: number };
const positions: Record<string, Point> = {
  variables: { x: 110, y: 250 },
  conditionals: { x: 320, y: 125 },
  loops: { x: 535, y: 205 },
  arrays: { x: 320, y: 380 },
  functions: { x: 535, y: 395 },
  "array-iteration": { x: 765, y: 250 },
};

function edgePath(from: Point, to: Point) {
  const midpoint = (from.x + to.x) / 2;
  return `M ${from.x} ${from.y} C ${midpoint} ${from.y}, ${midpoint} ${to.y}, ${to.x} ${to.y}`;
}

export function ConceptMap({ concepts, mastery: serverMastery }: { concepts: readonly Concept[]; mastery: Record<ConceptId, number> }) {
  // Canonical browser record wins over the server snapshot so the map
  // shows the same % as check-in/workspace/parent report.
  const [localMastery, setLocalMastery] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    try {
      const record = readLocalMasteryRecord(getOrCreateBrowserLearnerId());
      if (record.mastery.length > 0 && !isDemoSampleMastery(record.mastery)) {
        setLocalMastery(Object.fromEntries(record.mastery.map((item) => [item.conceptId, item.probability])));
      }
    } catch { /* keep server snapshot */ }
  }, []);
  const mastery = (localMastery ?? serverMastery) as Record<ConceptId, number>;
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState<ConceptId | null>(null);
  const unlocked = useMemo(() => Object.fromEntries(concepts.map((concept) => [concept.id, isConceptEligible(concept.id, mastery)])), [concepts, mastery]);
  const frontier = concepts.filter((concept) => unlocked[concept.id]).sort((a, b) => (mastery[a.id] ?? 0) - (mastery[b.id] ?? 0))[0]?.id;

  // Honest unlock explanation: which prerequisites are below the bar and
  // by how much. The map never hard-blocks exploration — a locked concept
  // routes to the check-in, and the arena stays open from its own picker.
  function lockReason(concept: Concept): string {
    const missing = concept.prerequisites
      .filter((prerequisite) => (mastery[prerequisite] ?? 0) < 0.65)
      .map((prerequisite) => {
        const title = concepts.find((item) => item.id === prerequisite)?.title ?? prerequisite;
        return `${title} at ${Math.round((mastery[prerequisite] ?? 0) * 100)}% (needs 65%)`;
      });
    return missing.length
      ? `Locked until ${missing.join(" and ")} — take the check-in or practise those concepts first.`
      : "Complete prerequisites to unlock.";
  }

  // Short two-line form for the SVG map only, where the full sentence
  // clipped at the right-hand nodes. Still names each prerequisite, its
  // current percent and the 65% bar; the full wording stays in the
  // aria-label, phone list and hover tooltip.
  function lockReasonShort(concept: Concept): string[] {
    const missing = concept.prerequisites.filter((prerequisite) => (mastery[prerequisite] ?? 0) < 0.65);
    if (!missing.length) return ["Complete prerequisites", "to unlock"];
    const needs = missing.map((prerequisite) => {
      const title = concepts.find((item) => item.id === prerequisite)?.title ?? prerequisite;
      return `${title} ${Math.round((mastery[prerequisite] ?? 0) * 100)}%`;
    });
    return [`Needs ${needs.join(" + ")}`, "at 65% — check-in first"];
  }

  function openConcept(conceptId: ConceptId) {
    if (!unlocked[conceptId]) { router.push("/assessment"); return; }
    const arenaMission = LEARNING_MISSIONS.find((mission) => mission.conceptId === conceptId && mission.id in ARENA_MISSION_DETAILS);
    router.push(arenaMission ? `/arena?mission=${arenaMission.id}` : "/arena");
  }

  return <div className="glass-card aurora relative overflow-hidden rounded-2xl p-3 sm:min-h-[540px] sm:p-5">
    <div className="pointer-events-none absolute inset-0 opacity-35 [background-image:linear-gradient(rgba(255,255,255,.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.04)_1px,transparent_1px)] [background-size:44px_44px]" />
    <div className="relative space-y-2 sm:hidden">
      {concepts.map((concept) => {
        const percent = Math.round((mastery[concept.id] ?? 0) * 100);
        const locked = !unlocked[concept.id];
        const isFrontier = frontier === concept.id;
        return <button type="button" key={concept.id} onClick={() => openConcept(concept.id)} onFocus={() => setActive(concept.id)} onBlur={() => setActive(null)} className={`pill-pop flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left ${isFrontier ? "border-brand/50 bg-brand/[.07] shadow-[0_0_24px_rgba(232,185,106,.18)]" : "border-white/10 bg-white/[.02]"}`}>
          {locked ? <LockKeyhole size={15} className="shrink-0 text-white/45" /> : <span className="w-10 shrink-0 text-sm font-bold text-brand">{percent}%</span>}
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-white">{concept.title}</span><span className="block text-[11px] leading-4 text-white/45">{locked ? lockReason(concept) : isFrontier ? "Your next frontier" : "Continue in arena"}</span></span>
          <span className="shrink-0 text-[11px] font-bold text-brand">{locked ? "Check-in →" : "Continue →"}</span>
        </button>;
      })}
    </div>
    <svg viewBox="0 0 900 500" className="relative hidden w-full sm:block" role="img" aria-label="Animated concept prerequisite map">
      <g aria-hidden="true">
        {concepts.flatMap((concept, conceptIndex) => concept.prerequisites.map((prerequisite, edgeIndex) => {
          const from = positions[prerequisite];
          const to = positions[concept.id];
          return <motion.path key={`${prerequisite}-${concept.id}`} d={edgePath(from, to)} fill="none" stroke={unlocked[concept.id] ? "rgba(232,185,106,.38)" : "rgba(255,255,255,.13)"} strokeWidth="2" strokeDasharray="5 8" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: 0.8, delay: (conceptIndex + edgeIndex) * 0.12, ease: "easeOut" }} />;
        }))}
      </g>
      {concepts.map((concept, index) => {
        const point = positions[concept.id];
        const percent = Math.round((mastery[concept.id] ?? 0) * 100);
        const locked = !unlocked[concept.id];
        const circumference = 2 * Math.PI * 33;
        const isFrontier = frontier === concept.id;
        const isActive = active === concept.id;
        return <g key={concept.id} transform={`translate(${point.x}, ${point.y})`} className="cursor-pointer" role="button" tabIndex={0} aria-label={`${concept.title}, ${locked ? lockReason(concept) : `${percent}% mastery`}`} onClick={() => openConcept(concept.id)} onFocus={() => setActive(concept.id)} onBlur={() => setActive(null)} onMouseEnter={() => setActive(concept.id)} onMouseLeave={() => setActive(null)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openConcept(concept.id); } }}>
          <motion.circle r="46" className={isFrontier ? "frontier-glow" : undefined} fill={locked ? "#111518" : "#151b1e"} stroke={isFrontier ? "rgba(232,185,106,.8)" : isActive ? "rgba(255,255,255,.65)" : "rgba(255,255,255,.08)"} strokeWidth="1" animate={isFrontier && !reduceMotion ? { scale: [1, 1.06, 1], opacity: [0.92, 1, 0.92] } : undefined} transition={isFrontier && !reduceMotion ? { duration: 2.2, repeat: Infinity, ease: "easeInOut" } : undefined} />
          <circle r="34" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="5" />
          <motion.circle r="34" fill="none" stroke={locked ? "rgba(255,255,255,.22)" : percent >= 65 ? "#e8b96a" : "#b58c4a"} strokeWidth="5" strokeLinecap="round" strokeDasharray={circumference} initial={{ strokeDashoffset: circumference }} animate={{ strokeDashoffset: locked ? circumference : circumference * (1 - percent / 100) }} transition={{ duration: 0.9, delay: index * 0.1, type: "spring", stiffness: 120, damping: 20 }} transform="rotate(-90)" />
          {locked ? <foreignObject x="-12" y="-12" width="24" height="24"><div className="grid size-6 place-items-center text-white/45"><LockKeyhole size={15} /></div></foreignObject> : <text textAnchor="middle" dominantBaseline="central" className="fill-white text-[12px] font-semibold">{percent}%</text>}
          <text y="70" textAnchor="middle" stroke="#0b0e10" strokeWidth="3" style={{ paintOrder: "stroke" }} className={`text-[13px] font-semibold ${locked ? "fill-white/40" : "fill-white"}`}>{concept.title}</text>
          {locked ? (() => {
            // Anchor helper text inward at the map edges so it never
            // clips past the viewBox; dark halo keeps it legible where
            // it crosses connector lines.
            const anchor = point.x > 640 ? "end" : point.x < 200 ? "start" : "middle";
            const anchorX = anchor === "end" ? 58 : anchor === "start" ? -58 : 0;
            return <text x={anchorX} y="89" textAnchor={anchor} stroke="#0b0e10" strokeWidth="3" style={{ paintOrder: "stroke" }} className="fill-white/45 text-[10.5px]">{lockReasonShort(concept).map((line, lineIndex) => <tspan key={lineIndex} x={anchorX} dy={lineIndex === 0 ? 0 : 14}>{line}</tspan>)}</text>;
          })() : <text y="89" textAnchor="middle" stroke="#0b0e10" strokeWidth="3" style={{ paintOrder: "stroke" }} className="fill-white/45 text-[10.5px]">{isFrontier ? "Your next frontier" : "Continue in arena"}</text>}
        </g>;
      })}
    </svg>
    {active && <div className="pointer-events-none absolute left-5 top-5 z-10 max-w-[240px] rounded-xl border border-brand/30 bg-[#14191c]/95 p-4 shadow-2xl backdrop-blur sm:left-auto sm:right-5"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-brand">{unlocked[active] ? "Available next" : "Locked"}</p><h3 className="mt-2 text-sm font-semibold text-white">{concepts.find((concept) => concept.id === active)?.title}</h3><p className="mt-1 text-xs leading-5 text-white/55">{concepts.find((concept) => concept.id === active)?.description}</p>{!unlocked[active] && concepts.find((concept) => concept.id === active) && <p className="mt-2 text-xs leading-5 text-amber-200/80">{lockReason(concepts.find((concept) => concept.id === active)!)}</p>}<p className="mt-3 text-xs font-semibold text-white/75">Mastery {Math.round((mastery[active] ?? 0) * 100)}%</p><span className="mt-3 inline-block text-[11px] font-bold text-brand">{unlocked[active] ? "Continue →" : "Take the check-in →"}</span></div>}
  </div>;
}
