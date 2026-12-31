"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { SectionCard } from "@/components/ui/section-card";
import { LEARNING_MISSIONS, conceptTitle } from "@/data/learning";
import { fetchPublicQuestions, submitAssessmentAnswers } from "@/features/assessments/client-api";
import { resolveLocalLearnerId, readCompletedMissions, readLocalMasteryRecord, writeLocalMasteryRecord } from "@/features/assessments/local-mastery-store";
import {
  MOCK_TEST_MINUTES,
  conceptBreakdown,
  formatCountdown,
  pickMockMissions,
  readMockTestRecords,
  recordMockTest,
  type MockTestRecord,
} from "@/features/assessments/practice-test";
import type { AssessmentQuestion, AssessmentResult, LearningMission } from "@/types/domain";

/**
 * Timed mock test (F19): 12 check-in questions across all concepts plus
 * 3 real arena missions, 20 minutes on the clock. Honest labelling —
 * this is practice, not a validated exam, and there is no percentile
 * or rank because there is no real cohort to compare against. Mission
 * completion is read from the real local completion record.
 */
export default function MockTestPage() {
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [missions, setMissions] = useState<LearningMission[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(MOCK_TEST_MINUTES * 60);
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [missionsDone, setMissionsDone] = useState(0);
  const [history, setHistory] = useState<MockTestRecord[]>([]);
  const startedAtRef = useRef(0);
  const finishingRef = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      setHistory(readMockTestRecords(resolveLocalLearnerId()).slice(-5).reverse());
    } catch {
      setHistory([]);
    }
  }, []);

  useEffect(() => {
    if (phase !== "running") return;
    // Deadline-based: recompute from the start time so interval drift
    // or a throttled background tab cannot stretch the clock.
    const tick = () => setSecondsLeft(Math.max(0, MOCK_TEST_MINUTES * 60 - Math.floor((Date.now() - startedAtRef.current) / 1000)));
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase === "running" && secondsLeft === 0) void finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, phase]);

  const breakdown = useMemo(
    () => (result ? conceptBreakdown(questions, result.answers) : []),
    [questions, result],
  );

  async function start() {
    setError("");
    let loaded: AssessmentQuestion[];
    try {
      loaded = await fetchPublicQuestions();
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : "Questions could not be loaded.");
      return;
    }
    setQuestions(loaded);
    setMissions(pickMockMissions(LEARNING_MISSIONS));
    setAnswers({});
    setResult(null);
    setSecondsLeft(MOCK_TEST_MINUTES * 60);
    startedAtRef.current = Date.now();
    finishingRef.current = false;
    setPhase("running");
  }

  async function finish() {
    if (phase !== "running" || finishingRef.current) return;
    finishingRef.current = true;
    const learnerId = resolveLocalLearnerId();
    const answered = questions
      .filter((question) => answers[question.id])
      .map((question) => ({ questionId: question.id, choiceId: answers[question.id] }));
    let scored: AssessmentResult | null = null;
    if (answered.length > 0) {
      try {
        const current = readLocalMasteryRecord(learnerId);
        scored = await submitAssessmentAnswers(answered);
        writeLocalMasteryRecord(learnerId, { ...current, mastery: scored.mastery });
      } catch (finishError) {
        // Honest failure: no score is recorded as if grading happened.
        setError(finishError instanceof Error ? finishError.message : "Your answers could not be scored.");
        finishingRef.current = false;
        return;
      }
    }
    const completed = new Set(readCompletedMissions(learnerId));
    const done = missions.filter((mission) => completed.has(mission.id)).length;
    const secondsUsed = Math.min(MOCK_TEST_MINUTES * 60, Math.round((Date.now() - startedAtRef.current) / 1000));
    const record: MockTestRecord = {
      completedAt: new Date().toISOString(),
      score: scored?.score ?? 0,
      total: questions.length,
      missionsCompleted: done,
      missionsTotal: missions.length,
      secondsUsed,
    };
    setHistory(recordMockTest(learnerId, record).slice(-5).reverse());
    setResult(scored);
    setMissionsDone(done);
    setPhase("done");
  }

  return (
    <PageLayout>
      <PageIntro
        eyebrow="Mock test"
        title="Exam-style practice with a full breakdown."
        description={`12 questions across all 6 concepts plus 3 arena missions, ${MOCK_TEST_MINUTES} minutes on the clock.`}
      />
      {phase === "idle" && (
        <SectionCard>
          <p className="text-sm leading-6 text-muted">
            Missions open in the arena in a new tab so your test stays here. A mission you passed earlier counts, and the results say so.
          </p>
          <button type="button" onClick={() => void start()} className="mt-4 rounded-lg bg-brand px-4 py-3 text-sm font-bold text-[#171411] transition hover:bg-brand-dark">
            Start mock test
          </button>
          {error && <p role="alert" className="mt-3 text-sm text-[#ffb3aa]">{error}</p>}
          {history.length > 0 && (
            <div className="mt-6 border-t border-[var(--line)] pt-4">
              <h2 className="text-sm font-bold text-ink">Your past mock tests</h2>
              <ul className="mt-2 space-y-1.5 text-xs leading-5 text-muted">
                {history.map((record) => (
                  <li key={record.completedAt}>
                    {new Date(record.completedAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    {" · "}questions {record.score}/{record.total} · missions {record.missionsCompleted}/{record.missionsTotal} · {formatCountdown(record.secondsUsed)} used
                  </li>
                ))}
              </ul>
            </div>
          )}
        </SectionCard>
      )}

      {phase === "running" && (
        <div className="space-y-5">
          <div className="sticky top-20 z-30 flex items-center justify-between rounded-2xl border border-brand/30 bg-[var(--panel)] px-5 py-3">
            <p className="text-sm font-bold text-ink">Time left</p>
            <p role="timer" aria-label={`${Math.ceil(secondsLeft / 60)} minutes left`} className={`font-mono text-lg font-bold ${secondsLeft < 120 ? "text-[#ff9d94]" : "text-brand"}`}>{formatCountdown(secondsLeft)}</p>
          </div>
          <SectionCard>
            <h2 className="text-base font-bold text-ink">Part 1 · Questions</h2>
            <div className="mt-4 space-y-6">
              {questions.map((question, index) => (
                <fieldset key={question.id}>
                  <legend className="text-sm font-semibold leading-6 text-ink">
                    {index + 1}. <span className="text-muted">({conceptTitle(question.conceptId)})</span>
                  </legend>
                  <pre className="mt-1 whitespace-pre-wrap break-words font-sans text-sm leading-6 text-muted">{question.prompt}</pre>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {question.choices.map((choice) => (
                      <label key={choice.id} className={`cursor-pointer rounded-full border px-3.5 py-2 text-xs font-semibold transition focus-within:ring-2 focus-within:ring-brand/70 ${answers[question.id] === choice.id ? "border-brand/60 text-brand" : "border-[var(--line)] text-muted hover:border-brand/40"}`}>
                        <input
                          type="radio"
                          name={question.id}
                          value={choice.id}
                          checked={answers[question.id] === choice.id}
                          onChange={() => setAnswers((current) => ({ ...current, [question.id]: choice.id }))}
                          className="sr-only"
                        />
                        {choice.text}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          </SectionCard>
          <SectionCard>
            <h2 className="text-base font-bold text-ink">Part 2 · Missions</h2>
            <p className="mt-1 text-xs leading-5 text-muted">Open each in a new tab and pass its hidden tests. The clock keeps running.</p>
            <ul className="mt-3 space-y-2">
              {missions.map((mission) => (
                <li key={mission.id}>
                  <Link href={`/arena?mission=${mission.id}`} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel-raised)] px-4 py-3 text-sm font-bold text-ink transition hover:border-brand/50">
                    {mission.title}
                    <span className="text-xs font-semibold text-muted">{conceptTitle(mission.conceptId)} · {mission.estimatedMinutes} min</span>
                  </Link>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => void finish()} className="mt-5 rounded-lg bg-brand px-4 py-3 text-sm font-bold text-[#171411] transition hover:bg-brand-dark">
              Finish and see breakdown
            </button>
            {error && <p role="alert" className="mt-3 text-sm text-[#ffb3aa]">{error}</p>}
          </SectionCard>
        </div>
      )}

      {phase === "done" && (
        <SectionCard>
          <h2 className="text-lg font-bold text-ink">Your breakdown</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            Questions: {result?.score ?? 0} of {questions.length} correct. Missions completed (from your local record): {missionsDone} of {missions.length}.
            No rank, no percentile — compare only with your own past attempts below.
          </p>
          {breakdown.length > 0 && (
            <ul className="mt-4 space-y-2">
              {breakdown.map((entry) => (
                <li key={entry.conceptId} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3 text-sm">
                  <span className="font-semibold text-ink">{conceptTitle(entry.conceptId)}</span>
                  <span className="text-muted">{entry.correct}/{entry.total} correct</span>
                </li>
              ))}
            </ul>
          )}
          {result && (
            <div className="mt-5 space-y-3 border-t border-[var(--line)] pt-4">
              {questions.map((question, index) => {
                const graded = result.answers.find((answer) => answer.questionId === question.id);
                return (
                  <p key={question.id} className="text-xs leading-5 text-muted">
                    <strong className={graded?.correct ? "text-brand" : "text-[#ff9d94]"}>{index + 1}. {graded ? (graded.correct ? "Correct" : "Not quite") : "Skipped"}</strong>
                    {graded ? ` — ${graded.explanation}` : " — no answer was recorded for this one."}
                  </p>
                );
              })}
            </div>
          )}
          <button type="button" onClick={() => void start()} className="mt-5 rounded-lg border border-brand/40 px-4 py-3 text-sm font-bold text-brand transition hover:bg-brand/10">
            Take another mock test
          </button>
        </SectionCard>
      )}
    </PageLayout>
  );
}
