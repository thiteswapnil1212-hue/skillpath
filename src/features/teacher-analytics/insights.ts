// Pure teacher-insight helpers: weak-concept heatmap, rule-based at-risk
// flags, class CSV export, assignment due status, and a clearly labelled
// sample class for demo exploration. No I/O. Mastery figures derived here
// are estimates from recorded responses, never exact measures.

export interface ConceptStat {
  conceptId: string;
  correct: number;
  total: number;
}

export interface LearnerInsight {
  id: string;
  label: string;
  lastActiveAt: string | null;
  attemptCount: number;
  averagePercent: number | null;
  conceptStats: ConceptStat[];
  activeDates: string[];
  hintLevelMax: number | null;
  vivaSummary: string | null;
}

export function conceptStatsFromResponses(
  responses: readonly { conceptId: string | null; correct: boolean }[],
): ConceptStat[] {
  const byConcept = new Map<string, ConceptStat>();
  for (const response of responses) {
    if (!response.conceptId) continue;
    const stat = byConcept.get(response.conceptId) ?? { conceptId: response.conceptId, correct: 0, total: 0 };
    stat.total += 1;
    if (response.correct) stat.correct += 1;
    byConcept.set(response.conceptId, stat);
  }
  return [...byConcept.values()].sort((a, b) => a.conceptId.localeCompare(b.conceptId));
}

/** Estimated mastery percent for one concept, or null with no responses. */
export function masteryEstimatePercent(stat: ConceptStat | undefined): number | null {
  if (!stat || stat.total === 0) return null;
  return Math.round((stat.correct / stat.total) * 100);
}

export type HeatBand = "no-data" | "struggling" | "developing" | "strong";

export interface HeatCell {
  conceptId: string;
  correct: number;
  total: number;
  percent: number | null;
  band: HeatBand;
  learnersWithData: number;
}

export function heatBand(percent: number | null): HeatBand {
  if (percent === null) return "no-data";
  if (percent < 50) return "struggling";
  if (percent < 75) return "developing";
  return "strong";
}

/** Class x concept aggregation: where is the whole class struggling? */
export function buildHeatmap(learners: readonly LearnerInsight[], conceptIds: readonly string[]): HeatCell[] {
  return conceptIds.map((conceptId) => {
    let correct = 0;
    let total = 0;
    let learnersWithData = 0;
    for (const learner of learners) {
      const stat = learner.conceptStats.find((item) => item.conceptId === conceptId);
      if (stat && stat.total > 0) {
        correct += stat.correct;
        total += stat.total;
        learnersWithData += 1;
      }
    }
    const percent = total === 0 ? null : Math.round((correct / total) * 100);
    return { conceptId, correct, total, percent, band: heatBand(percent), learnersWithData };
  });
}

export interface AtRiskFlag {
  learnerId: string;
  label: string;
  reasons: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Simple rule-based signals, labelled as such in the UI. Not an AI verdict
 * and never a cheating judgement: inactive 7+ days, low recorded average,
 * or repeated misses in one concept.
 */
export function atRiskLearners(learners: readonly LearnerInsight[], now = new Date()): AtRiskFlag[] {
  const flags: AtRiskFlag[] = [];
  for (const learner of learners) {
    const reasons: string[] = [];
    if (!learner.lastActiveAt) {
      reasons.push("No recorded activity yet");
    } else {
      const inactiveDays = Math.floor((now.getTime() - new Date(learner.lastActiveAt).getTime()) / DAY_MS);
      if (inactiveDays >= 7) reasons.push(`Inactive for ${inactiveDays} days`);
    }
    if (learner.averagePercent !== null && learner.attemptCount >= 2 && learner.averagePercent < 50) {
      reasons.push(`Recorded average is ${learner.averagePercent}% across ${learner.attemptCount} attempts`);
    }
    const repeated = learner.conceptStats.find((stat) => stat.total - stat.correct >= 3);
    if (repeated) reasons.push(`Missed ${repeated.total - repeated.correct} responses in one concept`);
    if (reasons.length > 0) flags.push({ learnerId: learner.id, label: learner.label, reasons });
  }
  return flags;
}

export type DueStatus = "no-due-date" | "overdue" | "due-soon" | "open";

export function assignmentDueStatus(dueAt: string | null | undefined, now = new Date()): { status: DueStatus; label: string } {
  if (!dueAt) return { status: "no-due-date", label: "No due date" };
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return { status: "no-due-date", label: "No due date" };
  const diffMs = due.getTime() - now.getTime();
  const dateLabel = due.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  if (diffMs < 0) return { status: "overdue", label: `Overdue · was due ${dateLabel}` };
  if (diffMs <= 2 * DAY_MS) return { status: "due-soon", label: `Due soon · ${dateLabel}` };
  return { status: "open", label: `Due ${dateLabel}` };
}

export function csvCell(value: string | number | null): string {
  let text = value === null ? "" : String(value);
  // Spreadsheet formula injection: a string cell starting with =, +, -,
  // @, tab or CR executes as a formula when opened in a spreadsheet.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Students x concepts report. Mastery columns are estimates, labelled so. */
export function buildClassReportCsv(
  learners: readonly LearnerInsight[],
  conceptIds: readonly string[],
  conceptLabel: (conceptId: string) => string,
  sample: boolean,
): string {
  const header = [
    "Learner",
    "Attempts",
    "Average percent",
    "Last active",
    ...conceptIds.map((conceptId) => `${conceptLabel(conceptId)} mastery estimate %`),
    "Data source",
  ];
  const rows = learners.map((learner) => [
    learner.label,
    learner.attemptCount,
    learner.averagePercent,
    learner.lastActiveAt ? learner.lastActiveAt.slice(0, 10) : "",
    ...conceptIds.map((conceptId) => masteryEstimatePercent(learner.conceptStats.find((stat) => stat.conceptId === conceptId))),
    sample ? "Sample demo data" : "Recorded activity",
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}

export interface ClassOverview {
  classId: string;
  name: string;
  memberCount: number | null;
  assignmentCount: number;
  completionEstimatePercent: number | null;
}

export function classCompletionEstimate(submittedLearners: number, memberCount: number | null): number | null {
  if (memberCount === null || memberCount === 0) return null;
  return Math.min(100, Math.round((submittedLearners / memberCount) * 100));
}

/**
 * Sample class for exploring the teacher tools before real students join.
 * Always shown behind an explicit toggle and labelled as sample data;
 * never mixed into recorded activity.
 */
export function sampleLearners(now = new Date()): LearnerInsight[] {
  const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS).toISOString();
  const dateOnly = (days: number) => daysAgo(days).slice(0, 10);
  const stats = (rows: Array<[string, number, number]>): ConceptStat[] =>
    rows.map(([conceptId, correct, total]) => ({ conceptId, correct, total }));
  return [
    {
      id: "sample-asha",
      label: "Sample learner Asha (demo data)",
      lastActiveAt: daysAgo(0),
      attemptCount: 6,
      averagePercent: 82,
      conceptStats: stats([["variables", 5, 5], ["conditionals", 4, 5], ["loops", 3, 5], ["arrays", 4, 5], ["functions", 3, 4], ["array-iteration", 2, 5]]),
      activeDates: [dateOnly(0), dateOnly(1), dateOnly(2), dateOnly(4)],
      hintLevelMax: 1,
      vivaSummary: "Sample viva: explained the loop counter correctly.",
    },
    {
      id: "sample-rohan",
      label: "Sample learner Rohan (demo data)",
      lastActiveAt: daysAgo(9),
      attemptCount: 3,
      averagePercent: 44,
      conceptStats: stats([["variables", 3, 5], ["conditionals", 2, 5], ["loops", 1, 5], ["arrays", 2, 4]]),
      activeDates: [dateOnly(9), dateOnly(11)],
      hintLevelMax: 3,
      vivaSummary: null,
    },
    {
      id: "sample-meera",
      label: "Sample learner Meera (demo data)",
      lastActiveAt: daysAgo(1),
      attemptCount: 5,
      averagePercent: 68,
      conceptStats: stats([["variables", 4, 5], ["conditionals", 4, 5], ["loops", 2, 5], ["arrays", 3, 5], ["functions", 2, 4], ["array-iteration", 1, 4]]),
      activeDates: [dateOnly(1), dateOnly(3), dateOnly(5)],
      hintLevelMax: 2,
      vivaSummary: "Sample viva: base case explained, recursive step needed a hint.",
    },
  ];
}
