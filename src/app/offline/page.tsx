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
        title="Internet nahi hai, par practice rukegi nahi."
        description="This page was not cached yet. Pages you opened before — Learn, Arena, Glossary, Practice — keep working offline from this device's cache."
      />
      <SectionCard>
        <h2 className="text-lg font-bold text-ink">Offline me kya chalega?</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6 text-muted">
          <li>Pehle khule hue pages: notes, missions, glossary.</li>
          <li>Python missions browser me chalte hain — bas Pyodide ka pehla load internet se hona chahiye.</li>
          <li>Login, class data aur naye results ke liye internet chahiye hoga.</li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/learn" className="rounded-lg bg-brand px-4 py-2.5 text-xs font-bold text-[#171411] hover:bg-brand-dark">Learning path kholo</Link>
          <Link href="/arena" className="rounded-lg border border-brand/50 px-4 py-2.5 text-xs font-bold text-brand hover:bg-brand/10">Coding arena kholo</Link>
        </div>
      </SectionCard>
    </PageLayout>
  );
}
