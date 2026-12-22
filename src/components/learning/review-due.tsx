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

  useEffect(() => {
    try {
      const learnerId = initialLearnerId ?? getOrCreateBrowserLearnerId();
      setDue(dueReviews(readReviewRecords(learnerId), new Date()));
    } catch {
      setDue([]);
    }
  }, [initialLearnerId]);

  if (due.length === 0) return null;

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
