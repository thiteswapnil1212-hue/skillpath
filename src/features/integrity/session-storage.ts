import type { SessionEvent } from "@/types/domain";

// Arena timelines are scoped per learner identity. The legacy unscoped
// keys ("skillpath:arena-session") are deliberately never read again, so
// a previous account's attempt cannot appear for a new account.
export function arenaSessionStorageKey(learnerId: string): string {
  return `skillpath:arena-session:${learnerId}`;
}

export function arenaSessionHistoryStorageKey(learnerId: string): string {
  return `skillpath:arena-sessions:${learnerId}`;
}

export interface StoredArenaSession {
  sessionId: string;
  learnerId?: string;
  events: SessionEvent[];
}

export function isStoredArenaSession(value: unknown): value is StoredArenaSession {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { sessionId?: unknown; learnerId?: unknown; events?: unknown };
  return typeof candidate.sessionId === "string"
    && (candidate.learnerId === undefined || typeof candidate.learnerId === "string")
    && Array.isArray(candidate.events)
    && candidate.events.every((event) => {
      if (!event || typeof event !== "object") return false;
      const item = event as Record<string, unknown>;
      return typeof item.id === "string"
        && item.sessionId === candidate.sessionId
        && (item.kind === "edit" || item.kind === "run" || item.kind === "submit" || item.kind === "focus-change")
        && typeof item.occurredAt === "string";
    });
}

export function readStoredArenaSessions(learnerId: string): StoredArenaSession[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(arenaSessionHistoryStorageKey(learnerId)) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter(isStoredArenaSession).filter((session) => session.learnerId === learnerId)
      : [];
  } catch {
    return [];
  }
}

/** Every identity-scoped session in this browser (teacher demo review). */
export function readAllStoredArenaSessions(): StoredArenaSession[] {
  const sessions: StoredArenaSession[] = [];
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key) continue;
      if (key.startsWith("skillpath:arena-sessions:")) {
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
        if (Array.isArray(parsed)) sessions.push(...parsed.filter(isStoredArenaSession));
      } else if (key.startsWith("skillpath:arena-session:")) {
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
        if (isStoredArenaSession(parsed)) sessions.push(parsed);
      }
    }
  } catch {
    return sessions;
  }
  return sessions.filter((session, index, all) => all.findIndex((item) => item.sessionId === session.sessionId) === index);
}
