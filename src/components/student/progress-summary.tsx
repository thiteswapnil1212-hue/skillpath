import { Flame, Goal } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import { AnimatedNumber } from "@/components/ui/text-animation";
import { CONCEPT_GRAPH } from "@/features/adaptive-learning";
import type { ConceptMastery } from "@/types/domain";

export function ProgressSummary({ mastery, streakDays }: { mastery: readonly ConceptMastery[]; streakDays?: number }) {
  const explored = mastery.filter((item) => item.probability > 0).length;
  const stats = [
    { label: "Concepts explored", value: <AnimatedNumber value={explored} suffix={` of ${CONCEPT_GRAPH.length}`} />, note: explored ? "Based on saved progress" : "Complete a check-in to begin", icon: Goal, color: "text-brand bg-brand-soft" },
    // Practice minutes have no data source anywhere (no durations are
    // recorded), so there is no "Practice this week" card — a hardcoded 0
    // would be a fabricated number. The streak below only renders when the
    // caller passes the real value from the progress API.
    ...(streakDays === undefined ? [] : [{ label: "Learning streak", value: <AnimatedNumber value={streakDays} suffix={streakDays === 1 ? " day" : " days"} />, note: streakDays > 0 ? "Based on saved activity" : "No streak recorded yet", icon: Flame, color: "text-[#f0b8c8] bg-[#35252c]" }]),
  ];

  return <div className="grid gap-3 sm:grid-cols-3">{stats.map(({ label, value, note, icon: Icon, color }) => <SectionCard key={label} className="p-4 sm:p-5"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-muted">{label}</span><span className={`grid size-8 place-items-center rounded-xl ${color}`}><Icon size={16} /></span></div><p className="mt-3 text-2xl font-extrabold tracking-tight text-ink">{value}</p><p className="mt-1 text-[11px] text-muted">{note}</p></SectionCard>)}</div>;
}
