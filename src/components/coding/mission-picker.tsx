"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { getOrCreateBrowserLearnerId, readCompletedMissions } from "@/features/assessments/local-mastery-store";

export interface PickerMission {
  id: string;
  title: string;
  estimatedMinutes: number;
}

/**
 * Arena mission picker with real completion state: a checkmark appears only
 * for missions whose hidden tests this learner has actually passed in this
 * browser (recorded by the code editor on a passing submit). Nothing is
 * seeded — a fresh browser shows no checkmarks.
 */
export function MissionPicker({ missions, currentMissionId, learnerId }: { missions: PickerMission[]; currentMissionId: string; learnerId?: string }) {
  const [completed, setCompleted] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const id = learnerId ?? getOrCreateBrowserLearnerId();
        setCompleted(new Set(readCompletedMissions(id)));
      } catch {
        setCompleted(new Set());
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [learnerId]);

  const completedCount = missions.filter((mission) => completed.has(mission.id)).length;

  return <div>
    <nav aria-label="Arena missions" className="mt-4 flex flex-wrap gap-2">
      {missions.map((item, index) => {
        const isCurrent = item.id === currentMissionId;
        const isCompleted = completed.has(item.id);
        return <Link key={item.id} href={`/arena?mission=${item.id}`} aria-current={isCurrent ? "page" : undefined} aria-label={isCompleted ? `${item.title} (completed)` : item.title} className={isCurrent ? "inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-brand-dark to-brand px-3.5 py-2.5 text-xs font-bold text-[#171411] shadow-[0_8px_24px_rgba(232,185,106,0.35)] ring-1 ring-brand/60 transition hover:-translate-y-0.5" : "inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-xs font-semibold text-muted transition hover:-translate-y-0.5 hover:border-brand/50 hover:text-ink"}>
          <span className={isCurrent ? "text-[10px] font-bold text-[#171411]/60" : "text-[10px] font-bold text-white/30"}>{String(index + 1).padStart(2, "0")}</span>
          {item.title}
          {isCompleted ? <Check size={13} aria-hidden="true" className={isCurrent ? "text-[#171411]" : "text-[#9ae0c8]"} /> : null}
          <span className={isCurrent ? "text-[10px] font-semibold text-[#171411]/60" : "text-[10px] font-semibold text-white/30"}>{item.estimatedMinutes} min</span>
        </Link>;
      })}
    </nav>
    <p className="mt-3 text-[11px] font-semibold text-muted" role="status">
      {completedCount === 0
        ? "No missions completed in this browser yet — pass a mission's hidden tests and it gets a checkmark here."
        : `${completedCount} of ${missions.length} missions completed in this browser.`}
    </p>
  </div>;
}
