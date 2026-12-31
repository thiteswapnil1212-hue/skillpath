"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, Flame, Grid3X3, UsersRound } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import { CONCEPT_TITLES, conceptTitle } from "@/data/learning";
import { calculateStreakDays } from "@/features/teacher-analytics/summary";
import {
  atRiskLearners,
  buildClassReportCsv,
  buildHeatmap,
  classCompletionEstimate,
  conceptStatsFromResponses,
  masteryEstimatePercent,
  sampleLearners,
  type LearnerInsight,
} from "@/features/teacher-analytics/insights";
import type { ApiResponse } from "@/types/api";
import { LessonAndCopyCheck } from "@/components/teacher/lesson-and-copycheck";

const CONCEPT_IDS = Object.keys(CONCEPT_TITLES);

type AnalyticsPayload = {
  classes: Array<{ id: string; name: string; inviteCode: string }>;
  students: Array<{
    student: { id: string; email: string; lastActivityAt: string };
    attemptCount: number;
    diagnosticAverage: number | null;
    practiceAverage: number | null;
    events: Array<{ occurredAt: string }>;
    attempts: Array<{
      submittedAt: string;
      responses: Array<{ conceptId: string | null; correct: boolean }>;
    }>;
  }>;
};

type AssignmentSummary = { id: string; status: string; classIds?: string[] };

const BAND_STYLES: Record<string, string> = {
  "no-data": "border-[var(--line)] text-muted",
  struggling: "border-[#7a3535] bg-[#2a1719] text-[#ffb3aa]",
  developing: "border-[#6b5527] bg-[#29200f] text-[#e8bd64]",
  strong: "border-[#35543a] bg-[#14231a] text-[#a9d9ad]",
};

export function ClassInsights() {
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [assignments, setAssignments] = useState<AssignmentSummary[]>([]);
  const [memberIds, setMemberIds] = useState<Record<string, string[] | null>>({});
  const [showSample, setShowSample] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [analyticsResponse, assignmentsResponse] = await Promise.all([
          fetch("/api/teacher/analytics", { cache: "no-store" }),
          fetch("/api/teacher/assignments", { cache: "no-store" }),
        ]);
        const analyticsPayload = await analyticsResponse.json() as ApiResponse<AnalyticsPayload>;
        if (!analyticsResponse.ok || !analyticsPayload.ok) {
          throw new Error(analyticsPayload.ok ? "Class insights could not be loaded." : analyticsPayload.error.message);
        }
        if (!active) return;
        setAnalytics(analyticsPayload.data);
        const assignmentsPayload = await assignmentsResponse.json() as ApiResponse<AssignmentSummary[]>;
        if (assignmentsResponse.ok && assignmentsPayload.ok) setAssignments(assignmentsPayload.data);
        const ids: Record<string, string[] | null> = {};
        await Promise.all(analyticsPayload.data.classes.map(async (item) => {
          try {
            const response = await fetch(`/api/teacher/classes/${encodeURIComponent(item.id)}/members`, { cache: "no-store" });
            const payload = await response.json() as ApiResponse<{ members: Array<{ learnerId: string }> }>;
            ids[item.id] = response.ok && payload.ok ? payload.data.members.map((member) => member.learnerId) : null;
          } catch {
            ids[item.id] = null;
          }
        }));
        if (active) setMemberIds(ids);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Class insights could not be loaded.");
      }
    };
    void load();
    return () => { active = false; };
  }, []);

  const recordedLearners = useMemo<LearnerInsight[]>(() => (analytics?.students ?? []).map((item) => {
    const averages = [item.diagnosticAverage, item.practiceAverage].filter((value): value is number => value !== null);
    return {
      id: item.student.id,
      label: item.student.email,
      lastActiveAt: item.student.lastActivityAt || null,
      attemptCount: item.attemptCount,
      averagePercent: averages.length ? Math.round(averages.reduce((sum, value) => sum + value, 0) / averages.length) : null,
      conceptStats: conceptStatsFromResponses(item.attempts.flatMap((attempt) => attempt.responses)),
      activeDates: [...new Set([
        ...item.events.map((event) => event.occurredAt.slice(0, 10)),
        ...item.attempts.map((attempt) => attempt.submittedAt.slice(0, 10)),
      ])],
      hintLevelMax: null,
      vivaSummary: null,
    };
  }), [analytics]);

  const learners = showSample ? sampleLearners() : recordedLearners;
  const heatmap = useMemo(() => buildHeatmap(learners, CONCEPT_IDS), [learners]);
  const atRisk = useMemo(() => atRiskLearners(learners), [learners]);
  const submittedIds = new Set(recordedLearners.filter((learner) => learner.attemptCount > 0).map((learner) => learner.id));

  function downloadCsv() {
    const csv = buildClassReportCsv(learners, CONCEPT_IDS, conceptTitle, showSample);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = showSample ? "skillpath-class-report-sample.csv" : "skillpath-class-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (error) return <p role="alert" className="border border-[#7a3535] bg-[#241719] px-4 py-3 text-sm text-[#ffb3aa]">{error}</p>;
  if (!analytics) return <p role="status" className="border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm text-muted">Loading class insights…</p>;

  return (
    <div className="space-y-5">
      <SectionCard>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-ink"><UsersRound size={17} className="text-brand" />Class overview</h2>
            <p className="mt-1 text-xs text-muted">Members, assignments, and completion per class.</p>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted">
            <input type="checkbox" checked={showSample} onChange={(event) => { setShowSample(event.target.checked); setExpandedId(null); }} className="size-4 accent-[#e8b96a]" />
            Show sample class
          </label>
        </div>
        {showSample && <p role="status" className="mt-3 border border-[#6b5527] bg-[#29200f] px-3 py-2 text-xs text-[#e8bd64]">Sample class — for exploring the tools.</p>}
        {showSample ? (
          <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm text-muted">Sample data is shown below only — your real classes and their numbers are hidden while the sample is on, so the two never mix.</p>
        ) : analytics.classes.length === 0 ? (
          <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm text-muted">Sample class overview below — create a real class to replace it with your students.</p>
        ) : analytics.classes.length === 0 ? (
          <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm text-muted">No classes yet. Create a class below, share its invite code, and this overview fills in as students join and submit.</p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {analytics.classes.map((item) => {
              const classMemberIds = memberIds[item.id] ?? null;
              const members = classMemberIds === null ? null : classMemberIds.length;
              const classAssignments = assignments.filter((assignment) => assignment.status === "published" && (!assignment.classIds?.length || assignment.classIds.includes(item.id))).length;
              const completion = classCompletionEstimate(classMemberIds === null ? 0 : classMemberIds.filter((id) => submittedIds.has(id)).length, members);
              return (
                <div key={item.id} className="rounded-xl border border-[var(--line)] bg-black/20 p-4">
                  <p className="text-sm font-semibold text-ink">{item.name}</p>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div><dt className="text-[10px] uppercase tracking-wide text-muted">Members</dt><dd className="mt-1 text-base font-bold text-ink">{members ?? "—"}</dd></div>
                    <div><dt className="text-[10px] uppercase tracking-wide text-muted">Assignments</dt><dd className="mt-1 text-base font-bold text-ink">{classAssignments}</dd></div>
                    <div><dt className="text-[10px] uppercase tracking-wide text-muted">Submitted est.</dt><dd className="mt-1 text-base font-bold text-ink">{completion === null ? "—" : `${completion}%`}</dd></div>
                  </dl>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      <SectionCard>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-ink"><Grid3X3 size={17} className="text-brand" />Weak-concept heatmap</h2>
            <p className="mt-1 text-xs text-muted">Correct-response rate per concept — a guide for what to reteach.</p>
          </div>
          <button type="button" onClick={downloadCsv} disabled={learners.length === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2.5 text-xs font-semibold text-white/75 hover:border-brand disabled:opacity-50">
            <Download size={13} />Export class report CSV
          </button>
        </div>
        {learners.length === 0 ? (
          <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm text-muted">No submissions yet — the heatmap fills in after the first class activity.</p>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6" aria-label="Concept heatmap">
            {heatmap.map((cell) => (
              <li key={cell.conceptId} className={`rounded-xl border p-3 ${BAND_STYLES[cell.band]}`}>
                <p className="text-[11px] font-semibold">{conceptTitle(cell.conceptId)}</p>
                <p className="mt-2 text-xl font-extrabold">{cell.percent === null ? "No data" : `${cell.percent}%`}</p>
                <p className="mt-1 text-[10px] opacity-80">{cell.total === 0 ? "No responses yet" : `${cell.correct}/${cell.total} correct · ${cell.learnersWithData} learner${cell.learnersWithData === 1 ? "" : "s"}`}</p>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <LessonAndCopyCheck heatmap={heatmap} showSample={showSample} />

      <SectionCard>
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink"><AlertTriangle size={17} className="text-brand" />Learners to check in with</h2>
        <p className="mt-1 text-xs text-muted">Inactive 7+ days, low average, or repeated misses.</p>
        {learners.length === 0 ? (
          <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm text-muted">No learners yet.</p>
        ) : atRisk.length === 0 ? (
          <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm text-muted">No learner matches these signals right now.</p>
        ) : (
          <ul className="mt-4 space-y-2 border-t border-[var(--line)] pt-4">
            {atRisk.map((flag) => (
              <li key={flag.learnerId} className="rounded-lg border border-[#6b5527] bg-[#29200f]/60 px-3 py-2.5 text-xs text-[#e8bd64]">
                <strong>{flag.label}</strong> — {flag.reasons.join(" · ")}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard>
        <h2 className="text-lg font-bold text-ink">Learner drill-down</h2>
        <p className="mt-1 text-xs text-muted">Tap a learner for concept mastery, streak, and recent activity.</p>
        {learners.length === 0 ? (
          <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm text-muted">Students appear here after they join a class and submit work.</p>
        ) : (
          <div className="mt-4 divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {learners.map((learner) => {
              const expanded = expandedId === learner.id;
              const streak = calculateStreakDays(learner.activeDates);
              return (
                <article key={learner.id} className="py-3 first:pt-2">
                  <button type="button" aria-expanded={expanded} onClick={() => setExpandedId(expanded ? null : learner.id)} className="grid w-full gap-2 text-left sm:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] sm:items-center">
                    <span className="text-sm font-semibold text-ink">{learner.label}</span>
                    <span className="text-xs text-muted">Attempts <strong className="text-ink">{learner.attemptCount}</strong></span>
                    <span className="text-xs text-muted">Average <strong className="text-ink">{learner.averagePercent === null ? "—" : `${learner.averagePercent}%`}</strong></span>
                    <span className="inline-flex items-center gap-1 text-xs text-muted"><Flame size={12} className="text-brand" />{streak}-day streak</span>
                  </button>
                  {expanded && (
                    <div className="mt-3 space-y-3 border-t border-white/10 pt-3">
                      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {CONCEPT_IDS.map((conceptId) => {
                          const estimate = masteryEstimatePercent(learner.conceptStats.find((stat) => stat.conceptId === conceptId));
                          return (
                            <div key={conceptId}>
                              <div className="flex justify-between text-[11px]"><span className="text-muted">{conceptTitle(conceptId)} mastery estimate</span><strong className="text-ink">{estimate === null ? "No data" : `${estimate}%`}</strong></div>
                              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${conceptTitle(conceptId)} mastery estimate ${estimate === null ? "no data" : `${estimate} percent`}`}>
                                <div className="h-full rounded-full bg-brand" style={{ width: `${estimate ?? 0}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-xs text-muted">
                        Last active: {learner.lastActiveAt ? new Date(learner.lastActiveAt).toLocaleString() : "No recorded activity"}
                        {" · "}Hint usage: {learner.hintLevelMax === null ? "not recorded for class attempts" : `reached level ${learner.hintLevelMax} of 3`}
                        {" · "}Viva: {learner.vivaSummary ?? "no viva result recorded here"}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
