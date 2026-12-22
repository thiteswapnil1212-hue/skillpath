"use client";

import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { getOrCreateBrowserLearnerId } from "@/features/assessments/local-mastery-store";
import { isBookmarked, toggleBookmark, type Bookmark as BookmarkRecord } from "@/features/assessments/bookmarks";

/** Save/remove a mission or concept note in this browser (F29). */
export function BookmarkButton({ kind, id, title, href }: { kind: BookmarkRecord["kind"]; id: string; title: string; href: string }) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      setSaved(isBookmarked(getOrCreateBrowserLearnerId(), kind, id));
    } catch {
      setSaved(false);
    }
  }, [kind, id]);

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove bookmark for ${title}` : `Bookmark ${title} to revisit later`}
      onClick={() => {
        try {
          setSaved(toggleBookmark(getOrCreateBrowserLearnerId(), {
            kind,
            id,
            title,
            href,
            savedAt: new Date().toISOString(),
          }));
        } catch {
          // Bookmarks are best-effort local state.
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-xs font-semibold text-muted transition hover:border-brand/50 hover:text-ink"
    >
      {saved ? <BookmarkCheck size={13} className="text-brand" /> : <Bookmark size={13} />}
      {saved ? "Bookmarked" : "Bookmark"}
    </button>
  );
}
