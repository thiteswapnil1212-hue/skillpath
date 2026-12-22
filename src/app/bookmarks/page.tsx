"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { SectionCard } from "@/components/ui/section-card";
import { Badge } from "@/components/ui/badge";
import { getOrCreateBrowserLearnerId } from "@/features/assessments/local-mastery-store";
import { readBookmarks, toggleBookmark, type Bookmark } from "@/features/assessments/bookmarks";

/**
 * Bookmarks (F29): missions and concept notes saved in this browser.
 * Nothing is seeded — a fresh browser shows an honest empty state.
 */
export default function BookmarksPage() {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      setBookmarks(readBookmarks(getOrCreateBrowserLearnerId()));
    } catch {
      setBookmarks([]);
    }
    setLoaded(true);
  }, []);

  function remove(bookmark: Bookmark) {
    try {
      toggleBookmark(getOrCreateBrowserLearnerId(), bookmark);
      setBookmarks(readBookmarks(getOrCreateBrowserLearnerId()));
    } catch {
      // Bookmarks are best-effort local state.
    }
  }

  return (
    <PageLayout>
      <PageIntro
        eyebrow="Bookmarks"
        title="Saved to revisit."
        description="Missions and concept notes you bookmarked in this browser. They stay on this device only."
      />
      <SectionCard>
        {!loaded ? (
          <p className="text-sm leading-6 text-muted">Loading your bookmarks…</p>
        ) : bookmarks.length === 0 ? (
          <div>
            <p className="text-sm leading-6 text-muted">
              No bookmarks yet in this browser. Open a mission or a concept note and tap Bookmark — it will wait for you here.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/arena" className="rounded-lg bg-brand px-4 py-3 text-sm font-bold text-[#171411] transition hover:bg-brand-dark">
                Open the arena
              </Link>
              <Link href="/learn" className="rounded-lg border border-[var(--line)] px-4 py-3 text-sm font-bold text-ink transition hover:border-brand/50">
                Open the learning path
              </Link>
            </div>
          </div>
        ) : (
          <ul className="space-y-2">
            {bookmarks.map((bookmark) => (
              <li key={`${bookmark.kind}-${bookmark.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel-raised)] px-4 py-3">
                <Link href={bookmark.href} className="flex items-center gap-3 text-sm font-bold text-ink transition hover:text-brand">
                  <Badge tone={bookmark.kind === "mission" ? "gold" : "gray"}>{bookmark.kind === "mission" ? "Mission" : "Concept"}</Badge>
                  {bookmark.title}
                </Link>
                <span className="flex items-center gap-3">
                  <span className="text-xs text-muted">
                    Saved {new Date(bookmark.savedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                  </span>
                  <button
                    type="button"
                    onClick={() => remove(bookmark)}
                    aria-label={`Remove bookmark for ${bookmark.title}`}
                    className="rounded-full border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-muted transition hover:border-brand/50 hover:text-ink"
                  >
                    Remove
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </PageLayout>
  );
}
