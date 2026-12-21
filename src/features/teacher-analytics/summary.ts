export interface LearnerSnapshot {
  id: string;
  name: string;
  initials: string;
  progress: number;
  activity: string;
  mastery: Readonly<Record<string, number>>;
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
