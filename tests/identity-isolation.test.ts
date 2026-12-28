import { afterEach, describe, expect, it, vi } from "vitest";
import { announcementsStorageKey, readAnnouncements, writeAnnouncements } from "@/features/classes/announcements";
import { arenaSessionHistoryStorageKey, arenaSessionStorageKey, readStoredArenaSessions } from "@/features/integrity/session-storage";
import { LEARNING_MISSIONS } from "@/data/learning";

function makeStorage(seed: Record<string, string> = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}

describe("identity-scoped browser records", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("announcements stay in their scope and legacy posts never leak", () => {
    const legacy = JSON.stringify([{ id: "old", classId: null, className: null, title: "QA", body: "old", createdAt: "2026-12-01T00:00:00.000Z" }]);
    vi.stubGlobal("window", { localStorage: makeStorage({ "skillpath:class-announcements": legacy }) });
    expect(readAnnouncements("demo")).toEqual([]);
    writeAnnouncements("demo", [{ id: "d1", classId: null, className: null, title: "Demo note", body: "hi", createdAt: "2026-12-27T00:00:00.000Z" }]);
    expect(readAnnouncements("demo")).toHaveLength(1);
    expect(readAnnouncements("account-new")).toEqual([]);
    expect(announcementsStorageKey("demo")).not.toBe(announcementsStorageKey("account-new"));
  });

  it("arena timeline history is per identity", () => {
    const session = { sessionId: "s1", learnerId: "account-old", events: [] };
    vi.stubGlobal("localStorage", makeStorage({
      [arenaSessionHistoryStorageKey("account-old")]: JSON.stringify([session]),
      "skillpath:arena-sessions": JSON.stringify([session]),
    }));
    expect(readStoredArenaSessions("account-old")).toHaveLength(1);
    expect(readStoredArenaSessions("account-new")).toEqual([]);
    expect(arenaSessionStorageKey("account-new")).not.toBe(arenaSessionStorageKey("account-old"));
  });

  it("landing mission count is the real mission total", () => {
    expect(LEARNING_MISSIONS).toHaveLength(30);
  });
});
