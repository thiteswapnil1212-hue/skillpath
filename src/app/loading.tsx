import { PageLayout } from "@/components/layout/page-layout";

export default function LoadingPage() {
  return <PageLayout>
    <div role="status" aria-label="Loading" className="mx-auto max-w-xl space-y-4">
      <div className="h-4 w-32 animate-pulse rounded-full bg-white/10" />
      <div className="h-9 w-3/4 animate-pulse rounded-xl bg-white/10" />
      <div className="h-4 w-full animate-pulse rounded-full bg-white/[.07]" />
      <div className="h-4 w-2/3 animate-pulse rounded-full bg-white/[.07]" />
      <div className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/[.03]" />
      <p className="text-xs font-semibold text-muted">Loading…</p>
    </div>
  </PageLayout>;
}
