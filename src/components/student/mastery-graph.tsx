"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { ConceptMastery } from "@/types/domain";
import { conceptTitle } from "@/data/learning";
import { getOrCreateBrowserLearnerId, isDemoSampleMastery, readLocalMasteryRecord } from "@/features/assessments/local-mastery-store";

/**
 * Mastery over time, from real local snapshots only. A snapshot is
 * recorded when the learner opens this panel and their saved mastery
 * estimates differ from the last snapshot — nothing is seeded, so a
 * fresh browser honestly shows an empty state instead of a fake curve.
 * Mastery is an estimate, and the copy says so.
 */
export interface MasterySnapshot {
  at: string;
  values: Record<string, number>;
}

export function masteryHistoryKey(learnerId: string): string {
  if (!learnerId.trim()) throw new TypeError("A learner id is required to access mastery history.");
  return `skillpath:mastery-history:${learnerId.startsWith("demo-") && typeof window !== "undefined" ? getOrCreateBrowserLearnerId() : learnerId}`;
}

/** Pure: appends a snapshot only when the estimates actually changed. */
export function withMasterySnapshot(
  list: readonly MasterySnapshot[],
  mastery: readonly ConceptMastery[],
  now: Date,
): MasterySnapshot[] {
  if (mastery.length === 0) return [...list];
  const values: Record<string, number> = {};
  for (const item of mastery) values[item.conceptId] = Math.round(item.probability * 1000) / 1000;
  const last = list[list.length - 1];
  if (last && JSON.stringify(last.values) === JSON.stringify(values)) return [...list];
  return [...list, { at: now.toISOString(), values }].slice(-60);
}

function isSnapshot(value: unknown): value is MasterySnapshot {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.at === "string" && !!item.values && typeof item.values === "object";
}

export function readMasterySnapshots(learnerId: string): MasterySnapshot[] {
  try {
    const raw = window.localStorage.getItem(masteryHistoryKey(learnerId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter(isSnapshot) : [];
  } catch {
    return [];
  }
}

function averagePercent(snapshot: MasterySnapshot): number {
  const values = Object.values(snapshot.values);
  if (values.length === 0) return 0;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100);
}

export function MasteryGraph({ learnerId: initialLearnerId }: { learnerId?: string }) {
  const [snapshots, setSnapshots] = useState<MasterySnapshot[]>([]);

  useEffect(() => {
    try {
      const learnerId = initialLearnerId ?? getOrCreateBrowserLearnerId();
      const saved = readLocalMasteryRecord(learnerId).mastery;
      // Demo sample estimates must not become "real" graph history.
      const mastery = isDemoSampleMastery(saved) ? [] : saved;
      const next = withMasterySnapshot(readMasterySnapshots(learnerId), mastery, new Date());
      window.localStorage.setItem(masteryHistoryKey(learnerId), JSON.stringify(next));
      setSnapshots(next);
    } catch {
      setSnapshots([]);
    }
  }, [initialLearnerId]);

  if (snapshots.length < 2) {
    return (
      <section aria-label="Mastery over time" className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-5 py-4">
        <h2 className="text-sm font-bold text-ink">Mastery over time</h2>
        <p className="mt-2 text-xs leading-5 text-muted">
          No graph yet — it is drawn from your real saved mastery estimates in this browser, and they have not changed across visits yet.{" "}
          <Link href="/assessment" className="font-bold text-brand underline underline-offset-4">Take the check-in</Link>{" "}
          or practise a mission, then come back.
        </p>
      </section>
    );
  }

  const width = 560;
  const height = 140;
  const points = snapshots.map((snapshot, index) => {
    const x = snapshots.length === 1 ? 0 : (index / (snapshots.length - 1)) * (width - 16) + 8;
    const y = height - 12 - (averagePercent(snapshot) / 100) * (height - 32);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const latest = snapshots[snapshots.length - 1];

  return (
    <section aria-label="Mastery over time" className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ink">Mastery over time</h2>
        <p className="text-[11px] font-semibold text-muted">Average estimate now: {averagePercent(latest)}% · {snapshots.length} saved points in this browser</p>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Average mastery estimate across ${snapshots.length} saved points, latest ${averagePercent(latest)} percent`} className="mt-3 w-full">
        <line x1="8" y1={height - 12 - 0.65 * (height - 32)} x2={width - 8} y2={height - 12 - 0.65 * (height - 32)} stroke="rgba(232,185,106,.35)" strokeDasharray="4 4" />
        <polyline points={points.join(" ")} fill="none" stroke="#e8b96a" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <p className="text-[11px] leading-5 text-muted">Dashed line is the 65% concept-unlock bar. Estimates come from your check-ins, missions, and viva in this browser — they are estimates, not exam marks.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {Object.entries(latest.values).map(([conceptId, value]) => (
          <li key={conceptId} className="rounded-full border border-[var(--line)] px-3 py-1.5 text-[11px] font-semibold text-muted">
            {conceptTitle(conceptId)} · {Math.round(value * 100)}%
          </li>
        ))}
      </ul>
    </section>
  );
}
