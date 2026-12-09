import type { Metadata } from "next";
import { ArrowLeft, CheckCheck, Clock3 } from "lucide-react";
import Link from "next/link";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { Badge } from "@/components/ui/badge";
import { SectionCard } from "@/components/ui/section-card";
import { CodeEditor } from "@/components/coding/code-editor";
import { MentorPanel } from "@/components/learning/mentor-panel";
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
  return <PageLayout>
    <Link href="/student" className="mb-6 inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-brand"><ArrowLeft size={14} /> Student workspace</Link>
    <PageIntro eyebrow="Coding arena" title={mission.title} description={mission.description} />
    <nav aria-label="Arena missions" className="mb-6 flex flex-wrap gap-2">
      {arenaMissions.map((item) => <Link key={item.id} href={`/arena?mission=${item.id}`} aria-current={item.id === mission.id ? "page" : undefined} className={item.id === mission.id ? "rounded-full bg-brand px-3.5 py-2 text-xs font-bold text-[#171411]" : "rounded-full border border-[var(--line)] px-3.5 py-2 text-xs font-semibold text-muted hover:text-ink"}>{item.title}</Link>)}
    </nav>
    <div className="grid gap-5 xl:grid-cols-[330px_1fr]">
      <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
        <SectionCard>
          <Badge>{detail.badge}</Badge>
          <h2 className="mt-4 text-lg font-bold text-ink">The challenge</h2>
          <p className="mt-2 text-sm leading-6 text-muted">{detail.challenge}</p>
          <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel-raised)] p-4"><div className="text-[10px] font-bold uppercase tracking-[0.13em] text-muted">Example</div><pre className="mt-2 text-xs leading-5 text-ink">{detail.example}</pre></div>
          <div className="mt-4 space-y-2 text-xs leading-5 text-muted">{detail.checks.map((check) => <p key={check} className="flex items-start gap-2"><CheckCheck size={14} className="mt-0.5 shrink-0 text-brand" /> {check}</p>)}<p className="flex items-start gap-2"><Clock3 size={14} className="mt-0.5 shrink-0 text-brand" /> Suggested time: {mission.estimatedMinutes} minutes.</p></div>
        </SectionCard>
        <MentorPanel />
      </aside>
      <section aria-label="Code editor and results"><CodeEditor key={mission.id} learnerId={session?.id} missionId={mission.id} /></section>
    </div>
    <p className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-xs leading-5 text-muted"><strong className="text-ink">Python and JavaScript</strong> run visible code, hidden checks, and hostile-input timeout tests locally in your browser. <strong className="text-ink">TypeScript</strong> still uses the configured server execution provider.</p>
  </PageLayout>;
}
