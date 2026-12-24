"use client";

import { useEffect, useState } from "react";
import { getOrCreateBrowserLearnerId } from "@/features/assessments/local-mastery-store";
import { readAttempts, type AttemptRecord } from "@/features/assessments/solution-history";

/**
 * Past submits for this mission from this browser (F13). Renders nothing
 * until a real submit exists — no seeded history.
 */
export function AttemptHistory({ missionId, learnerId: initialLearnerId }: { missionId: string; learnerId?: string }) {
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);

  useEffect(() => {
    try {
      const learnerId = initialLearnerId ?? getOrCreateBrowserLearnerId();
      setAttempts(readAttempts(learnerId, missionId).slice(-50).reverse());
    } catch {
      setAttempts([]);
    }
  }, [missionId, initialLearnerId]);

  if (attempts.length === 0) return null;

  return (
    <section aria-label="Your past submits for this mission" className="mt-4 rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-5 py-4">
      <h2 className="text-sm font-bold text-ink">Your past submits in this browser{attempts.length >= 50 ? " (latest 50)" : ""}</h2>
      <ul className="mt-3 space-y-2">
        {attempts.map((attempt, index) => (
          <li key={`${attempt.at}-${index}`} className="flex flex-wrap items-baseline justify-between gap-2 text-xs leading-5 text-muted">
            <span>
              {new Date(attempt.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
              {" · "}{attempt.language}
              {attempt.hintLevel ? ` · hints to level ${attempt.hintLevel}` : " · no hints opened"}
            </span>
            <span className={attempt.total > 0 && attempt.passed / attempt.total >= 0.6 ? "font-bold text-brand" : "font-semibold text-ink"}>
              {attempt.passed} of {attempt.total} hidden tests
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
