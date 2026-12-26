import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, LockKeyhole } from "lucide-react";
import { PageLayout, PageIntro } from "@/components/layout/page-layout";
import { ConceptMap } from "@/components/learning/concept-map";
import { LearnNextStep, LocalMasterySummary } from "@/components/learning/local-mastery-summary";
import { ReviewDue } from "@/components/learning/review-due";
import { VisualExplanationSection } from "@/components/learning/visual-explanation";
import { CONCEPT_GRAPH } from "@/features/adaptive-learning";
import { getCurrentLearnerId, getLearnerMastery } from "@/features/assessments/mastery-store";
import { listPublishedAssignments } from "@/features/teacher-portal/server-store";

export const metadata: Metadata = { title: "Learning path" };

export default async function LearningPage() {
  const learnerId = await getCurrentLearnerId();
  const savedMastery = learnerId ? await getLearnerMastery(learnerId) : null;
  const mastery = Object.fromEntries((savedMastery ?? []).map((item) => [item.conceptId, item.probability]));
  let visualGuides: Array<{ id: string; title: string; visualExplanation: NonNullable<Awaited<ReturnType<typeof listPublishedAssignments>>[number]["visualExplanation"]> }> = [];
  try {
    visualGuides = (await listPublishedAssignments()).flatMap((assignment) => assignment.visualExplanation ? [{ id: assignment.id, title: assignment.title, visualExplanation: assignment.visualExplanation }] : []);
  } catch {
    visualGuides = [];
  }

  return (
    <PageLayout>
      <PageIntro eyebrow="Learning path" title="Your concept map" description="Six concepts in prerequisite order, with your progress on each one.">
      </PageIntro>

      <ReviewDue />
      <LocalMasterySummary />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="surface-card noise-overlay overflow-hidden rounded-2xl border border-white/10 bg-[#111619]">
          <div className="flex flex-wrap items-end justify-between gap-5 border-b border-white/10 px-5 py-5 sm:px-7">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-.04em] text-white">Concepts in order</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/50">Learn each concept before the ones that depend on it.</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[.03] px-3 py-2 text-right">
              <p className="text-[10px] font-bold uppercase tracking-[.14em] text-white/40">Path progress</p>
              <p className="mt-1 text-sm font-semibold text-white">{CONCEPT_GRAPH.length} <span className="font-normal text-white/45">concepts</span></p>
            </div>
          </div>
          <div className="p-3 sm:p-5"><ConceptMap concepts={CONCEPT_GRAPH} mastery={mastery} /></div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-white/10 px-5 py-4 text-[11px] text-white/45 sm:px-7">
            <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-brand" /> Measured progress</span>
            <span className="inline-flex items-center gap-2"><CheckCircle2 size={13} className="text-brand" /> Available</span>
            <span className="inline-flex items-center gap-2"><LockKeyhole size={13} /> Locked by prerequisites</span>
          </div>
        </section>

        <aside className="space-y-5">
          <LearnNextStep />

          <section className="glass-card rounded-2xl p-6">
            <p className="eyebrow text-white/45">How the path works</p>
            <div className="mt-5 space-y-4">
              {["Take the check-in", "Practise the next concept", "Move to the next concept"].map((step, index) => <div key={step} className="flex items-start gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-lg border border-brand/25 bg-brand/[.08] text-xs font-bold text-brand">{index + 1}</span><p className="pt-1 text-sm text-white/65">{step}</p></div>)}
            </div>
          </section>
        </aside>
      </div>

      <section className="mt-8">
        <h2 className="mt-2 text-2xl font-semibold tracking-[-.04em] text-white">Concept notes</h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-white/50">Short notes for every concept. Read one, then practise it in the arena.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CONCEPT_GRAPH.map((concept) => <Link key={concept.id} href={`/learn/${concept.id}`} className="rounded-2xl border border-white/10 bg-[#111619] p-5 transition hover:border-brand/50">
            <span className="block text-base font-bold text-white">{concept.title}</span>
            <span className="mt-1 block text-sm leading-6 text-white/50">{concept.description}</span>
            <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-brand">Read the note <ArrowRight size={13} /></span>
          </Link>)}
        </div>
      </section>

      <div className="mt-8"><VisualExplanationSection guides={visualGuides} /></div>
    </PageLayout>
  );
}
