import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { SectionCard } from "@/components/ui/section-card";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <PageLayout>
      <PageIntro
        eyebrow="Offline"
        title="No internet, but practice does not stop."
        description="This page was not cached yet. Pages you opened before — Learn, Arena, Glossary, Practice — keep working offline from this device's cache."
      />
      <SectionCard>
        <h2 className="text-lg font-bold text-ink">What works offline?</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6 text-muted">
          <li>Pages you opened before: notes, missions, glossary.</li>
          <li>Python missions run in your browser — Pyodide just needs its first load from the internet.</li>
          <li>Login, class data and new results need the internet.</li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/learn" className="rounded-lg bg-brand px-4 py-2.5 text-xs font-bold text-[#171411] hover:bg-brand-dark">Open learning path</Link>
          <Link href="/arena" className="rounded-lg border border-brand/50 px-4 py-2.5 text-xs font-bold text-brand hover:bg-brand/10">Open coding arena</Link>
        </div>
      </SectionCard>
    </PageLayout>
  );
}
