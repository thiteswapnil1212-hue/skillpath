"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Search } from "lucide-react";
import { getOrCreateBrowserLearnerId, MISSION_COMPLETED_EVENT, readCompletedMissions } from "@/features/assessments/local-mastery-store";

export interface PickerMission {
  id: string;
  title: string;
  estimatedMinutes: number;
  conceptId?: string;
  difficulty?: string;
}

type StatusFilter = "all" | "completed" | "remaining";

/**
 * Arena mission picker with real completion state: a checkmark appears only
 * for missions whose hidden tests this learner has actually passed in this
 * browser (recorded by the code editor on a passing submit). Nothing is
 * seeded — a fresh browser shows no checkmarks. The progress bar shows
 * real completion (passed / total), not mission position, and updates
 * immediately when a submit passes via MISSION_COMPLETED_EVENT.
 */
export function MissionPicker({ missions, currentMissionId, learnerId }: { missions: PickerMission[]; currentMissionId: string; learnerId?: string }) {
  const [completed, setCompleted] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  useEffect(() => {
    const refresh = () => {
      try {
        const id = learnerId ?? getOrCreateBrowserLearnerId();
        setCompleted(new Set(readCompletedMissions(id)));
      } catch {
        setCompleted(new Set());
      }
    };
    const timer = window.setTimeout(refresh, 0);
    window.addEventListener(MISSION_COMPLETED_EVENT, refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(MISSION_COMPLETED_EVENT, refresh);
    };
  }, [learnerId]);

  const completedCount = missions.filter((mission) => completed.has(mission.id)).length;
  const normalizedQuery = query.trim().toLowerCase();
  const visibleMissions = missions
    .map((mission, index) => ({ mission, index }))
    .filter(({ mission }) => {
      if (statusFilter === "completed" && !completed.has(mission.id)) return false;
      if (statusFilter === "remaining" && completed.has(mission.id)) return false;
      if (!normalizedQuery) return true;
      const haystack = `${mission.title} ${mission.conceptId ?? ""} ${mission.difficulty ?? ""}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });

  return <div>
    <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Missions completed" aria-valuemin={0} aria-valuemax={missions.length} aria-valuenow={completedCount} aria-valuetext={`${completedCount} of ${missions.length} missions completed`}>
      <div className="progress-fill-animated h-full rounded-full bg-gradient-to-r from-brand-dark to-brand shadow-[0_0_14px_rgba(232,185,106,.55)]" style={{ width: `${missions.length > 0 ? (completedCount / missions.length) * 100 : 0}%` }} />
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <label className="relative inline-flex items-center">
        <Search size={13} aria-hidden="true" className="pointer-events-none absolute left-3 text-muted" />
        <span className="sr-only">Search missions</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search missions…" className="w-44 rounded-full border border-[var(--line)] bg-[var(--panel)] py-2.5 pl-8 pr-3 text-xs font-semibold text-ink outline-none placeholder:text-muted focus:border-brand/60" />
      </label>
      {([["all", "All"], ["remaining", "Remaining"], ["completed", "Completed"]] as const).map(([value, label]) => (
        <button key={value} type="button" aria-pressed={statusFilter === value} onClick={() => setStatusFilter(value)} className={statusFilter === value ? "pill-pop rounded-full bg-gradient-to-r from-brand-dark to-brand px-3.5 py-2.5 text-xs font-bold text-[#171411] shadow-[0_8px_24px_rgba(232,185,106,0.35)]" : "pill-pop rounded-full border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-xs font-semibold text-muted hover:border-brand/50 hover:text-ink"}>{label}</button>
      ))}
    </div>
    <nav aria-label="Arena missions" className="mt-3 flex flex-wrap gap-2">
      {visibleMissions.map(({ mission: item, index }) => {
        const isCurrent = item.id === currentMissionId;
        const isCompleted = completed.has(item.id);
        return <Link key={item.id} href={`/arena?mission=${item.id}`} aria-current={isCurrent ? "page" : undefined} aria-label={isCompleted ? `${item.title} (completed)` : item.title} className={isCurrent ? "inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-brand-dark to-brand px-3.5 py-2.5 text-xs font-bold text-[#171411] shadow-[0_8px_24px_rgba(232,185,106,0.35)] ring-1 ring-brand/60 pill-pop" : "inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-xs font-semibold text-muted pill-pop hover:border-brand/50 hover:text-ink"}>
          <span className={isCurrent ? "text-[10px] font-bold text-[#171411]/60" : "text-[10px] font-bold text-white/30"}>{String(index + 1).padStart(2, "0")}</span>
          {item.title}
          {isCompleted ? <Check size={13} aria-hidden="true" className={isCurrent ? "text-[#171411]" : "text-[#9ae0c8]"} /> : null}
          <span className={isCurrent ? "text-[10px] font-semibold text-[#171411]/60" : "text-[10px] font-semibold text-white/30"}>{item.estimatedMinutes} min</span>
        </Link>;
      })}
      {visibleMissions.length === 0 ? <p className="text-xs font-semibold text-muted">No missions match that search. <button type="button" onClick={() => { setQuery(""); setStatusFilter("all"); }} className="font-bold text-brand underline underline-offset-4 hover:text-brand-dark">Clear search and show all {missions.length} missions</button></p> : null}
    </nav>
    <p className="mt-3 text-[11px] font-semibold text-muted" role="status">
      {completedCount === 0
        ? "No missions completed in this browser yet — pass a mission's hidden tests and it gets a checkmark here."
        : `${completedCount} of ${missions.length} missions completed in this browser.`}
    </p>
  </div>;
}
