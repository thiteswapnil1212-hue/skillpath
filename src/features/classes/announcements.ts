// Class announcements. Stored locally in this browser for now: with no
// Supabase env vars or migration applied there is no shared database row
// to write, so the UI labels these as saved on this device only. When the
// database is configured, this module is the one place to swap the local
// store for an API call; the shapes below already match that future row.

export interface ClassAnnouncement {
  id: string;
  classId: string | null;
  className: string | null;
  title: string;
  body: string;
  createdAt: string;
}

const STORAGE_KEY = "skillpath:class-announcements";
export const MAX_ANNOUNCEMENTS = 50;

export function withAnnouncement(
  current: readonly ClassAnnouncement[],
  announcement: ClassAnnouncement,
): ClassAnnouncement[] {
  return [announcement, ...current.filter((item) => item.id !== announcement.id)].slice(0, MAX_ANNOUNCEMENTS);
}

export function withoutAnnouncement(
  current: readonly ClassAnnouncement[],
  id: string,
): ClassAnnouncement[] {
  return current.filter((item) => item.id !== id);
}

function isAnnouncement(value: unknown): value is ClassAnnouncement {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string"
    && typeof item.title === "string"
    && typeof item.body === "string"
    && typeof item.createdAt === "string";
}

export function readAnnouncements(): ClassAnnouncement[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isAnnouncement).slice(0, MAX_ANNOUNCEMENTS);
  } catch {
    return [];
  }
}

export function writeAnnouncements(announcements: readonly ClassAnnouncement[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(announcements.slice(0, MAX_ANNOUNCEMENTS)));
  } catch {
    // Storage full or blocked: the in-memory list still shows this session.
  }
}
