import type { Metadata } from "next";
import Link from "next/link";
import { PageLayout } from "@/components/layout/page-layout";
import { SectionCard } from "@/components/ui/section-card";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFoundPage() {
  return <PageLayout>
    <SectionCard className="mx-auto max-w-xl text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 text-2xl font-bold text-ink">That page does not exist.</h1>
      <p className="mt-3 text-sm leading-6 text-muted">The link may be old or mistyped. The learning path and the arena are still here.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/" className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-[#171411] transition hover:bg-brand-dark">Back home</Link>
        <Link href="/learn" className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm font-semibold text-muted transition hover:border-brand/50 hover:text-ink">Learning path</Link>
        <Link href="/arena" className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm font-semibold text-muted transition hover:border-brand/50 hover:text-ink">Open the arena</Link>
      </div>
    </SectionCard>
  </PageLayout>;
}
