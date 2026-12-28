// Class announcements. Stored locally in this browser, scoped by owner:
// the shared "demo" scope is visible only inside the demo workspaces, and
// a signed-in teacher's scope is their own account id. Browser-local
// announcements are never shown to signed-in students — there is no
// shared database row yet, so WhatsApp share is the delivery path and
// the UI labels these as saved on this device only. The legacy unscoped
// key is deliberately ignored so old posts cannot leak to new accounts.

export interface ClassAnnouncement {
  id: string;
  classId: string | null;
  className: string | null;
  title: string;
  body: string;
  createdAt: string;
}

export function announcementsStorageKey(scope: string): string {
  return `skillpath:class-announcements:${scope}`;
}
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

export function readAnnouncements(scope: string): ClassAnnouncement[] {
  try {
    const raw = window.localStorage.getItem(announcementsStorageKey(scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isAnnouncement).slice(0, MAX_ANNOUNCEMENTS);
  } catch {
    return [];
  }
}

export function writeAnnouncements(scope: string, announcements: readonly ClassAnnouncement[]): void {
  try {
    window.localStorage.setItem(announcementsStorageKey(scope), JSON.stringify(announcements.slice(0, MAX_ANNOUNCEMENTS)));
  } catch {
    // Storage full or blocked: the in-memory list still shows this session.
  }
}
