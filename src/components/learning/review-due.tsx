"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { LEARNING_MISSIONS, conceptTitle } from "@/data/learning";
import { getOrCreateBrowserLearnerId } from "@/features/assessments/local-mastery-store";
import { dueReviews, readReviewRecords, type ReviewRecord } from "@/features/assessments/spaced-repetition";

/**
 * "Due for review" banner. Shows only reviews that are actually due from
 * real pass/viva events recorded in this browser — a fresh browser
 * renders nothing. Each review links to a mission of that concept;
 * passing it advances the schedule, failing resets it to tomorrow.
 */
export function ReviewDue({ learnerId: initialLearnerId }: { learnerId?: string }) {
  const [due, setDue] = useState<ReviewRecord[]>([]);
  const [nextDue, setNextDue] = useState<ReviewRecord | null>(null);

  useEffect(() => {
    try {
      const learnerId = initialLearnerId ?? getOrCreateBrowserLearnerId();
      const records = readReviewRecords(learnerId);
      const now = new Date();
      setDue(dueReviews(records, now));
      const upcoming = records
        .filter((record) => new Date(record.dueAt).getTime() > now.getTime())
        .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
      setNextDue(upcoming[0] ?? null);
    } catch {
      setDue([]);
      setNextDue(null);
    }
  }, [initialLearnerId]);

  if (due.length === 0) {
    if (!nextDue) return null;
    const mission = LEARNING_MISSIONS.find((item) => item.conceptId === nextDue.conceptId);
    return (
      <p className="mb-6 rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-5 py-3 text-xs leading-5 text-muted">
        No review is due yet. Your next {conceptTitle(nextDue.conceptId)} review is due{" "}
        {new Date(nextDue.dueAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}.
        {mission ? (
          <>
            {" "}Meanwhile, keep practising:{" "}
            <Link href={`/arena?mission=${mission.id}`} className="font-bold text-brand underline underline-offset-4">
              {mission.title}
            </Link>
          </>
        ) : null}
      </p>
    );
  }

  return (
    <section aria-labelledby="review-due-heading" className="glass-card mb-6 rounded-2xl border border-brand/30 px-5 py-4">
      <h2 id="review-due-heading" className="flex items-center gap-2 text-sm font-bold text-ink">
        <RotateCcw size={15} className="text-brand" /> Due for review
      </h2>
      <p className="mt-1 text-xs leading-5 text-muted">
        You practised {due.length === 1 ? "this concept" : "these concepts"} before — a quick re-attempt now helps it stick. Passing moves the next review further out; the schedule lives only in this browser.
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {due.map((record) => {
          const mission = LEARNING_MISSIONS.find((item) => item.conceptId === record.conceptId);
          return (
            <li key={record.conceptId}>
              {mission ? (
                <Link
                  href={`/arena?mission=${mission.id}`}
                  className="pill-pop inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand/10 px-3.5 py-2.5 text-xs font-bold text-brand hover:bg-brand/20"
                >
                  Review {conceptTitle(record.conceptId)}: {mission.title}
                </Link>
              ) : (
                <span className="inline-flex rounded-full border border-[var(--line)] px-3.5 py-2.5 text-xs font-semibold text-muted">
                  Review {conceptTitle(record.conceptId)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
