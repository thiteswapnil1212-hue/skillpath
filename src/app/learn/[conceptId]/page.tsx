import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock3 } from "lucide-react";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { Badge } from "@/components/ui/badge";
import { SectionCard } from "@/components/ui/section-card";
import { CONCEPT_GRAPH, getConcept } from "@/features/adaptive-learning/concept-graph";
import { getConceptNote } from "@/features/rag/retrieve-concept";
import { ARENA_MISSION_DETAILS, LEARNING_MISSIONS } from "@/data/learning";
import type { ConceptId } from "@/types/domain";
import { BookmarkButton } from "@/components/learning/bookmark-button";

export function generateStaticParams() {
  return CONCEPT_GRAPH.map((concept) => ({ conceptId: concept.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ conceptId: string }> }): Promise<Metadata> {
  const { conceptId } = await params;
  const concept = getConcept(conceptId as ConceptId);
  if (!concept) return { title: "Concept not found" };
  return { title: `${concept.title} — read the idea`, description: concept.description };
}

/**
 * Concept reading page: the same lesson note the mentor retrieves from,
 * browsable before coding. Content is the existing note material — no
 * separate claims — plus the real missions that practise this concept.
 */
export default async function ConceptPage({ params }: { params: Promise<{ conceptId: string }> }) {
  const { conceptId } = await params;
  const concept = getConcept(conceptId as ConceptId);
  if (!concept) notFound();
  const note = getConceptNote(concept.id);
  const missions = LEARNING_MISSIONS.filter((mission) => mission.conceptId === concept.id);
  const index = CONCEPT_GRAPH.findIndex((item) => item.id === concept.id);
  const previous = index > 0 ? CONCEPT_GRAPH[index - 1] : null;
  const next = index < CONCEPT_GRAPH.length - 1 ? CONCEPT_GRAPH[index + 1] : null;

  return <PageLayout>
    <Link href="/learn" className="mb-6 inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-brand"><ArrowLeft size={14} /> Learning path</Link>
    <PageIntro eyebrow={`Concept ${index + 1} of ${CONCEPT_GRAPH.length}`} title={concept.title} description={concept.description} />
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <SectionCard>
        <p className="eyebrow">Read the idea first</p>
        {note ? <>
          <p className="mt-4 text-base font-semibold leading-7 text-ink">{note.excerpt}</p>
          <p className="mt-4 text-sm leading-7 text-muted">{note.body}</p>
          {note.example ? <div className="mt-5 rounded-2xl border-2 border-brand/50 bg-brand/[.06] px-5 py-4">
            <h2 className="text-sm font-bold text-brand">Worked example — step by step</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink">{note.example}</p>
          </div> : null}
          {([
            ["When to use it", note.whenToUse],
            ["Common mistakes", note.commonMistakes],
            ["Edge cases", note.edgeCases],
          ] as const).map(([heading, text]) => text ? <div key={heading} className="mt-5">
            <h2 className="text-sm font-bold text-ink">{heading}</h2>
            <p className="mt-1.5 text-sm leading-7 text-muted">{text}</p>
          </div> : null)}
          <div className="mt-5"><BookmarkButton kind="concept" id={concept.id} title={concept.title} href={`/learn/${concept.id}`} /></div>
          <p className="mt-5 border-t border-[var(--line)] pt-4 text-[11px] leading-5 text-muted">These are the same lesson note sections the study-hint mentor searches and cites. Reading it first makes the missions below easier to reason about.</p>
        </> : <p className="mt-4 text-sm leading-6 text-muted">No lesson note exists for this concept yet. The missions below still practise it.</p>}
        {concept.prerequisites.length > 0 && <div className="mt-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-muted">Builds on</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {concept.prerequisites.map((id) => {
              const prerequisite = getConcept(id);
              return prerequisite ? <Link key={id} href={`/learn/${id}`} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-xs font-semibold text-muted transition hover:border-brand/50 hover:text-ink">{prerequisite.title}</Link> : null;
            })}
          </div>
        </div>}
      </SectionCard>
      <aside className="space-y-4">
        <SectionCard>
          <p className="eyebrow">Practise it</p>
          <div className="mt-4 space-y-2">
            {missions.map((mission) => <Link key={mission.id} href={mission.id in ARENA_MISSION_DETAILS ? `/arena?mission=${mission.id}` : "/arena"} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel-raised)] px-4 py-3 transition hover:border-brand/50">
              <span>
                <span className="block text-sm font-bold text-ink">{mission.title}</span>
                <span className="mt-0.5 block text-xs leading-5 text-muted">{mission.description}</span>
              </span>
              <Badge tone="gray"><Clock3 size={11} className="mr-1" /> {mission.estimatedMinutes} min</Badge>
            </Link>)}
          </div>
        </SectionCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {previous ? <Link href={`/learn/${previous.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-xs font-semibold text-muted transition hover:border-brand/50 hover:text-ink"><ArrowLeft size={13} /> {previous.title}</Link> : <span />}
          {next ? <Link href={`/learn/${next.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-xs font-semibold text-muted transition hover:border-brand/50 hover:text-ink">{next.title} <ArrowRight size={13} /></Link> : <span className="text-xs font-semibold text-muted">Last concept on the path</span>}
        </div>
      </aside>
    </div>
  </PageLayout>;
}
