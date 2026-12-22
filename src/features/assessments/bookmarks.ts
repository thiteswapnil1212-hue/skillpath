/**
 * Bookmarks (F29): missions and concept notes a learner saved to revisit,
 * kept only in this browser. Nothing is seeded — a fresh browser has an
 * honest empty list.
 */
export interface Bookmark {
  kind: "mission" | "concept";
  id: string;
  title: string;
  href: string;
  savedAt: string;
}

export function bookmarksKey(learnerId: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access bookmarks.");
  return `skillpath:bookmarks:${learnerId}`;
}

function isBookmark(value: unknown): value is Bookmark {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (item.kind === "mission" || item.kind === "concept")
    && typeof item.id === "string"
    && typeof item.title === "string"
    && typeof item.href === "string"
    && typeof item.savedAt === "string";
}

/** Pure toggle: adds the bookmark, or removes it if already saved. */
export function withBookmarkToggled(list: readonly Bookmark[], bookmark: Bookmark): Bookmark[] {
  const exists = list.some((item) => item.kind === bookmark.kind && item.id === bookmark.id);
  if (exists) return list.filter((item) => !(item.kind === bookmark.kind && item.id === bookmark.id));
  return [...list, bookmark];
}

export function readBookmarks(learnerId: string): Bookmark[] {
  try {
    const raw = window.localStorage.getItem(bookmarksKey(learnerId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter(isBookmark) : [];
  } catch {
    return [];
  }
}

/** Toggles and persists; returns true when the item is now bookmarked. */
export function toggleBookmark(learnerId: string, bookmark: Bookmark): boolean {
  const next = withBookmarkToggled(readBookmarks(learnerId), bookmark);
  window.localStorage.setItem(bookmarksKey(learnerId), JSON.stringify(next));
  return next.some((item) => item.kind === bookmark.kind && item.id === bookmark.id);
}

export function isBookmarked(learnerId: string, kind: Bookmark["kind"], id: string): boolean {
  return readBookmarks(learnerId).some((item) => item.kind === kind && item.id === id);
}
