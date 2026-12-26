"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { SectionCard } from "@/components/ui/section-card";
import { WhatsAppShareButton } from "@/components/teacher/whatsapp-share";
import { LEARNING_MISSIONS, conceptTitle } from "@/data/learning";
import {
  resolveLocalLearnerId,
  isDemoSampleMastery,
  readCompletedMissions,
  readLocalMasteryRecord,
} from "@/features/assessments/local-mastery-store";
import { readAttempts } from "@/features/assessments/solution-history";
import { calculateStreakDays } from "@/features/teacher-analytics/summary";
import { buildParentReport, readDailyRecords, type ParentReportData } from "@/features/growth/helpers";

/**
 * Weekly parent report from real records in this
 * browser only. No grades are invented — mastery is labelled an estimate
 * and a fresh browser shows an honest empty state. Share opens WhatsApp
 * with the text ready; the sender presses send themselves.
 */
export default function ParentReportPage() {
  const [report, setReport] = useState<ParentReportData | null>(null);

  useEffect(() => {
    const learnerId = resolveLocalLearnerId();
    const attempts = readAttempts(learnerId);
    const daily = readDailyRecords(learnerId);
    const activeDays = new Set<string>([
      ...attempts.map((attempt) => attempt.at.slice(0, 10)),
      ...daily.map((record) => record.dateKey),
    ]);
    const record = readLocalMasteryRecord(learnerId);
    setReport(buildParentReport({
      completedMissionIds: readCompletedMissions(learnerId),
      missionsTotal: LEARNING_MISSIONS.length,
      attempts,
      dailyRecords: daily,
      // Demo sample estimates are not this learner's practice.
      mastery: isDemoSampleMastery(record.mastery) ? [] : record.mastery,
      hasAssessmentRecord: Boolean(record.assessmentResult),
      streakDays: calculateStreakDays([...activeDays]),
    }));
  }, []);

  const shareText = report && report.hasAnyRecord
    ? [
        "SkillPath weekly report",
        `Missions complete: ${report.missionsCompleted}/${report.missionsTotal}`,
        `Active days this week: ${report.activeDaysThisWeek} · Streak: ${report.streakDays} days`,
        report.strongestConcept ? `Strongest topic: ${conceptTitle(report.strongestConcept)}` : "",
        report.nextFocusConcept ? `Next focus: ${conceptTitle(report.nextFocusConcept)}` : "",
        "Progress is estimated from practice answers.",
      ].filter(Boolean).join("\n")
    : "";

  return (
    <PageLayout>
      <PageIntro
        eyebrow="Parent report"
        title="This week's progress."
        description="Missions, streak, and topic progress in one page."
      />
      {!report ? (
        <div role="status" aria-label="Loading report" className="space-y-3"><div className="h-4 w-40 skeleton-shimmer rounded-full bg-white/10" /><div className="h-24 skeleton-shimmer rounded-2xl border border-white/10 bg-white/[.03]" /></div>
      ) : !report.hasAnyRecord ? (
        <SectionCard>
          <h2 className="text-lg font-bold text-ink">Practice has not started yet</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            No practice yet this week — finish a mission and this report fills in.
          </p>
          <Link href="/arena" className="mt-4 inline-block rounded-lg bg-brand px-4 py-2.5 text-xs font-bold text-[#171411] hover:bg-brand-dark">
            Start your first mission
          </Link>
        </SectionCard>
      ) : (
        <div className="space-y-5">
          <SectionCard>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: "Missions complete", value: `${report.missionsCompleted}/${report.missionsTotal}` },
                { label: "Active days this week", value: String(report.activeDaysThisWeek) },
                { label: "Streak (days)", value: String(report.streakDays) },
                { label: "Submits this week", value: String(report.attemptsThisWeek) },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-[var(--line)] bg-black/20 p-4 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">{item.label}</p>
                  <p className="mt-2 text-2xl font-extrabold text-ink">{item.value}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <p className="rounded-xl border border-[#35543a] bg-[#14231a] px-4 py-3 text-sm leading-6 text-[#a9d9ad]">
                Strongest topic: <strong>{report.strongestConcept ? conceptTitle(report.strongestConcept) : "—"}</strong>
              </p>
              <p className="rounded-xl border border-[#6b5527] bg-[#29200f] px-4 py-3 text-sm leading-6 text-[#e8bd64]">
                Next focus: <strong>{report.nextFocusConcept ? conceptTitle(report.nextFocusConcept) : "—"}</strong>
                {report.nextFocusConcept && (
                  <> · <Link href={`/learn/${report.nextFocusConcept}`} className="font-bold underline">open notes</Link></>
                )}
              </p>
            </div>
          </SectionCard>

          <SectionCard>
            <h2 className="text-lg font-bold text-ink">Topic progress</h2>
            
            {report.masteryEstimates.length === 0 ? (
              <p className="mt-4 text-sm text-muted">No topic progress yet.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {report.masteryEstimates.map((item) => (
                  <div key={item.conceptId}>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted">{conceptTitle(item.conceptId)}</span>
                      <strong className="text-ink">{item.percent}%</strong>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${conceptTitle(item.conceptId)} mastery estimate ${item.percent} percent`}>
                      <div className="h-full rounded-full bg-brand" style={{ width: `${item.percent}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-6 flex flex-wrap gap-2 print:hidden">
              <WhatsAppShareButton text={shareText} label="Send on WhatsApp" />
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-white/75 hover:border-brand">
                <Printer size={13} aria-hidden="true" /> Print / PDF
              </button>
            </div>
            <p className="mt-3 text-[11px] leading-5 text-muted">Progress is estimated from practice answers.</p>
          </SectionCard>
        </div>
      )}
    </PageLayout>
  );
}
