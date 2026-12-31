"use client";

import { Download } from "lucide-react";
import { LEARNING_MISSIONS, conceptTitle } from "@/data/learning";
import {
  resolveLocalLearnerId,
  isDemoSampleMastery,
  readCompletedMissions,
  readLocalMasteryRecord,
  readPracticeSeconds,
} from "@/features/assessments/local-mastery-store";
import { readAttempts } from "@/features/assessments/solution-history";
import { readMockTestRecords } from "@/features/assessments/practice-test";

/**
 * CSV export (F36) of the learner's own real local records — mastery
 * estimates, completed missions, attempts, mock tests, practice time.
 * Nothing is invented: a fresh browser exports honest empty sections.
 * Teacher class export needs live class data (env + migration), so it
 * is deliberately not faked here.
 */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export interface ProgressExportData {
  mastery: { conceptId: string; probability: number }[];
  completedMissionIds: string[];
  attempts: { missionId: string; at: string; language: string; passed: number; total: number; hintLevel: number | null }[];
  mockTests: { completedAt: string; score: number; total: number; missionsCompleted: number; missionsTotal: number; secondsUsed: number }[];
  practiceSeconds: number;
}

export function buildProgressCsv(data: ProgressExportData): string {
  const lines: string[] = ["section,item,value,detail"];
  for (const item of data.mastery) {
    lines.push(["mastery_estimate_percent", conceptTitle(item.conceptId), Math.round(item.probability * 100), "estimated from practice"].map(csvCell).join(","));
  }
  for (const missionId of data.completedMissionIds) {
    const mission = LEARNING_MISSIONS.find((item) => item.id === missionId);
    lines.push(["completed_mission", mission?.title ?? missionId, missionId, mission ? conceptTitle(mission.conceptId) : ""].map(csvCell).join(","));
  }
  for (const attempt of data.attempts) {
    lines.push(["attempt", attempt.missionId, `${attempt.passed}/${attempt.total}`, `${attempt.at} ${attempt.language}${attempt.hintLevel ? ` hints level ${attempt.hintLevel}` : ""}`].map(csvCell).join(","));
  }
  for (const mock of data.mockTests) {
    lines.push(["mock_test", mock.completedAt, `${mock.score}/${mock.total}`, `missions ${mock.missionsCompleted}/${mock.missionsTotal}, ${mock.secondsUsed}s used`].map(csvCell).join(","));
  }
  lines.push(["practice_seconds", "total", data.practiceSeconds, ""].map(csvCell).join(","));
  return lines.join("\n") + "\n";
}

export function ExportProgress({ learnerId: initialLearnerId }: { learnerId?: string }) {
  return (
    <section aria-label="Export your progress" className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-5 py-4">
      <h2 className="text-sm font-bold text-ink">Export your progress</h2>
      <p className="mt-2 text-xs leading-5 text-muted">
        Download a CSV of your progress — concept mastery, completed missions, attempts, mock tests, and practice time. Opens in Excel or Google Sheets.
      </p>
      <button
        type="button"
        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-brand/40 px-3.5 py-2.5 text-xs font-bold text-brand transition hover:bg-brand/10"
        onClick={() => {
          const learnerId = resolveLocalLearnerId(initialLearnerId);
          const record = readLocalMasteryRecord(learnerId);
          const csv = buildProgressCsv({
            // Demo sample estimates are not real records — never export them.
            mastery: isDemoSampleMastery(record.mastery) ? [] : record.mastery,
            completedMissionIds: readCompletedMissions(learnerId),
            attempts: readAttempts(learnerId),
            mockTests: readMockTestRecords(learnerId),
            practiceSeconds: readPracticeSeconds(learnerId),
          });
          const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
          const anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = "skillpath-progress.csv";
          anchor.click();
          URL.revokeObjectURL(url);
        }}
      >
        <Download size={13} /> Download CSV
      </button>
    </section>
  );
}
