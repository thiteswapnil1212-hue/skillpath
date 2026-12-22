import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, BookOpen, CheckCheck, Clock3 } from "lucide-react";
import Link from "next/link";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { Badge } from "@/components/ui/badge";
import { SectionCard } from "@/components/ui/section-card";
import { CodeEditor } from "@/components/coding/code-editor";
import { MissionPicker } from "@/components/coding/mission-picker";
import { MentorPanel } from "@/components/learning/mentor-panel";
import { ReviewDue } from "@/components/learning/review-due";
import { BookmarkButton } from "@/components/learning/bookmark-button";
import { AttemptHistory } from "@/components/coding/attempt-history";
import { getStudentSession } from "@/lib/auth/student-session";
import { ARENA_MISSION_DETAILS, LEARNING_MISSIONS } from "@/data/learning";

export const metadata: Metadata = { title: "Coding arena" };

export default async function ArenaPage({ searchParams }: { searchParams?: Promise<{ mission?: string }> }) {
  const session = await getStudentSession();
  const requested = (await searchParams)?.mission;
  const missionId = requested !== undefined && requested in ARENA_MISSION_DETAILS ? requested : "loop-count";
  const mission = LEARNING_MISSIONS.find((item) => item.id === missionId) ?? LEARNING_MISSIONS[0];
  const detail = ARENA_MISSION_DETAILS[mission.id];
  const arenaMissions = LEARNING_MISSIONS.filter((item) => item.id in ARENA_MISSION_DETAILS);
  const missionIndex = Math.max(0, arenaMissions.findIndex((item) => item.id === mission.id));
  const previousMission = missionIndex > 0 ? arenaMissions[missionIndex - 1] : null;
  // Mission of the day: deterministic date seed — the same pick for
  // everyone today, no fake personalisation.
  const missionOfTheDay = arenaMissions[Math.floor(Date.now() / 86_400_000) % arenaMissions.length];
  const nextMission = missionIndex < arenaMissions.length - 1 ? arenaMissions[missionIndex + 1] : null;
  return <PageLayout>
    <Link href="/student" className="mb-6 inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-brand"><ArrowLeft size={14} /> Student workspace</Link>
    <PageIntro eyebrow="Coding arena" title={mission.title} description={mission.description} />
    <ReviewDue learnerId={session?.id} />
    <div className="mb-6">
      <p className="glass-card mb-3 inline-flex flex-wrap items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-semibold text-muted">Mission of the day: {missionOfTheDay.id === mission.id ? <span className="text-brand">{missionOfTheDay.title} — you are on it</span> : <Link href={`/arena?mission=${missionOfTheDay.id}`} className="font-bold text-brand hover:underline">{missionOfTheDay.title}</Link>} <span className="text-white/30">(same pick for everyone today)</span></p>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <p className="eyebrow">Mission {missionIndex + 1} of {arenaMissions.length}</p>
        <p className="text-[11px] font-semibold text-muted">{mission.estimatedMinutes} min · {mission.difficulty}</p>
      </div>
      <MissionPicker missions={arenaMissions.map((item) => ({ id: item.id, title: item.title, estimatedMinutes: item.estimatedMinutes, conceptId: item.conceptId, difficulty: item.difficulty }))} currentMissionId={mission.id} learnerId={session?.id} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        {previousMission ? <Link href={`/arena?mission=${previousMission.id}`} className="pill-pop inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-xs font-semibold text-muted hover:border-brand/50 hover:text-ink"><ArrowLeft size={13} /> Previous: {previousMission.title}</Link> : <span />}
        {nextMission ? <Link href={`/arena?mission=${nextMission.id}`} className="pill-pop inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-xs font-semibold text-muted hover:border-brand/50 hover:text-ink">Next: {nextMission.title} <ArrowRight size={13} /></Link> : <span className="text-xs font-semibold text-muted">Last mission in the arena</span>}
      </div>
    </div>
    <div className="grid gap-5 xl:grid-cols-[330px_1fr]">
      <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
        <SectionCard>
          <p className="eyebrow">Mission {missionIndex + 1} of {arenaMissions.length}</p>
          <div className="mt-3"><Badge>{detail.badge}</Badge></div>
          <h2 className="mt-4 text-lg font-bold text-ink">The challenge</h2>
          <p className="mt-2 text-sm leading-6 text-muted">{detail.challenge}</p>
          <div className="mt-4 rounded-xl border border-[var(--line)] border-l-2 border-l-brand bg-[var(--panel-raised)] p-4"><div className="text-[10px] font-bold uppercase tracking-[0.13em] text-muted">Example</div><pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words text-xs leading-5 text-ink">{detail.example}</pre></div>
          <Link href={`/learn/${mission.conceptId}`} className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline"><BookOpen size={13} /> Read the idea first</Link>
          <div className="mt-3"><BookmarkButton kind="mission" id={mission.id} title={mission.title} href={`/arena?mission=${mission.id}`} /></div>
          <div className="mt-4 space-y-2 text-xs leading-5 text-muted">{detail.checks.map((check) => <p key={check} className="flex items-start gap-2"><CheckCheck size={14} className="mt-0.5 shrink-0 text-brand" /> {check}</p>)}<p className="flex items-start gap-2"><Clock3 size={14} className="mt-0.5 shrink-0 text-brand" /> Suggested time: {mission.estimatedMinutes} minutes.</p></div>
        </SectionCard>
        <MentorPanel conceptId={mission.conceptId} missionTitle={mission.title} />
      </aside>
      <section aria-label="Code editor and results"><CodeEditor key={mission.id} learnerId={session?.id} missionId={mission.id} /><AttemptHistory missionId={mission.id} learnerId={session?.id} /></section>
    </div>
    <p className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-xs leading-5 text-muted"><strong className="text-ink">Python and JavaScript</strong> run visible code, hidden checks, and hostile-input timeout tests locally in your browser. <strong className="text-ink">TypeScript</strong> runs on the server for signed-in accounts.</p>
  </PageLayout>;
}
