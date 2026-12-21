"use client";

import Link from "next/link";
import { PageLayout } from "@/components/layout/page-layout";
import { SectionCard } from "@/components/ui/section-card";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <PageLayout>
    <SectionCard className="mx-auto max-w-xl text-center">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="mt-3 text-2xl font-bold text-ink">This page hit an error.</h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        The error was caught here instead of breaking the whole app. Your saved progress in this browser is untouched.
        {error.digest ? <> Reference: <code className="font-mono text-xs">{error.digest}</code>.</> : null}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={reset} className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-[#171411] transition hover:bg-brand-dark">Try again</button>
        <Link href="/" className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm font-semibold text-muted transition hover:border-brand/50 hover:text-ink">Back home</Link>
        <Link href="/arena" className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm font-semibold text-muted transition hover:border-brand/50 hover:text-ink">Open the arena</Link>
      </div>
    </SectionCard>
  </PageLayout>;
}
