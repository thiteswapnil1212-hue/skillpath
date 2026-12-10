export interface LearnerSnapshot {
  id: string;
  name: string;
  initials: string;
  progress: number;
  activity: string;
  mastery: Readonly<Record<string, number>>;
}

export interface ClassSummary {
  learnerCount: number;
  onTrackCount: number;
  averageProgress: number;
  conceptWeaknesses: { conceptId: string; averageMastery: number; learnersBelowThreshold: number }[];
}

/** Aggregates sample or authenticated snapshots without coupling analytics to the UI. */
export function summarizeClass(learners: readonly LearnerSnapshot[], threshold = 0.65): ClassSummary {
  const conceptIds = [...new Set(learners.flatMap((learner) => Object.keys(learner.mastery)))];
  const conceptWeaknesses = conceptIds.map((conceptId) => {
    const scores = learners.flatMap((learner) => typeof learner.mastery[conceptId] === "number" ? [learner.mastery[conceptId]] : []);
    return {
      conceptId,
      averageMastery: scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0,
      learnersBelowThreshold: learners.filter((learner) => (learner.mastery[conceptId] ?? 0) < threshold).length,
    };
  }).sort((a, b) => a.averageMastery - b.averageMastery || a.conceptId.localeCompare(b.conceptId));

  return {
    learnerCount: learners.length,
    onTrackCount: learners.filter((learner) => learner.progress >= threshold * 100).length,
    averageProgress: learners.length ? Math.round(learners.reduce((sum, learner) => sum + learner.progress, 0) / learners.length) : 0,
    conceptWeaknesses,
  };
}

function toDayString(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/**
 * Counts consecutive active days ending on `asOf` (default: today, UTC).
 * `activeDates` holds "YYYY-MM-DD" day strings on which the learner was active.
 * Pure: no I/O, no current-time read beyond the `asOf` argument.
 * If the learner was not active on `asOf` itself, the streak counts back from
 * the previous day, so a streak is not lost the morning after an active day.
 */
export function calculateStreakDays(activeDates: readonly string[], asOf = new Date()): number {
  const active = new Set(activeDates.filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day)));
  if (active.size === 0) return 0;
  const cursor = new Date(toDayString(asOf) + "T00:00:00.000Z");
  if (!active.has(toDayString(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
  let streak = 0;
  while (active.has(toDayString(cursor))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}
