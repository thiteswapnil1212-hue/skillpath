"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, Flame, History } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import { CONCEPT_TITLES, LEARNING_MISSIONS, conceptTitle } from "@/data/learning";
import {
  resolveLocalLearnerId,
  readCompletedMissions,
  readLocalMasteryRecord,
  writeLocalMasteryRecord,
} from "@/features/assessments/local-mastery-store";
import { fetchPublicQuestions, submitAssessmentAnswers } from "@/features/assessments/client-api";
import { readAttempts } from "@/features/assessments/solution-history";
import { calculateStreakDays } from "@/features/teacher-analytics/summary";
import {
  deriveMistakes,
  mistakeConcepts,
  pickDailyChallenge,
  readDailyRecords,
  recordDailyChallenge,
  todayKey,
  type DailyRecord,
} from "@/features/growth/helpers";
import type { AssessmentQuestion, AssessmentResult } from "@/types/domain";

const CONCEPT_IDS = Object.keys(CONCEPT_TITLES);

/**
 * Daily challenge + learn from your mistakes.
 * The daily pick is date-seeded (same for everyone today, no server).
 * Completion is recorded only from real answers given here. The mistakes
 * set comes only from real recorded submits and the saved check-in —
 * a fresh browser sees an honest empty state, never seeded mistakes.
 */
export function DailyAndMistakes() {
  const [learnerId, setLearnerId] = useState("");
  const [records, setRecords] = useState<DailyRecord[]>([]);
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [mistakeTick, setMistakeTick] = useState(0);
  const [conceptByQuestion, setConceptByQuestion] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState("");

  const daily = useMemo(() => pickDailyChallenge(LEARNING_MISSIONS), []);
  const today = todayKey();
  const doneToday = records.find((record) => record.dateKey === today) ?? null;
  const streak = useMemo(() => {
    const days = new Set(records.map((record) => record.dateKey));
    if (learnerId) {
      for (const attempt of readAttempts(learnerId)) days.add(attempt.at.slice(0, 10));
      const assessedAt = readLocalMasteryRecord(learnerId).assessmentResult?.completedAt;
      if (assessedAt) days.add(assessedAt.slice(0, 10));
    }
    return calculateStreakDays([...days]);
  }, [records, learnerId]);

  useEffect(() => {
    const id = resolveLocalLearnerId();
    setLearnerId(id);
    setRecords(readDailyRecords(id));
    let active = true;
    fetchPublicQuestions({ conceptIds: CONCEPT_IDS, count: 30, seed: 7 })
      .then((pool) => {
        if (active) setConceptByQuestion(new Map(pool.map((question) => [question.id, question.conceptId as string])));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const mistakes = useMemo(() => {
    void mistakeTick;
    if (!learnerId) return [];
    const record = readLocalMasteryRecord(learnerId);
    const wrongIds = (record.assessmentResult?.answers ?? [])
      .filter((answer) => !answer.correct)
      .map((answer) => answer.questionId);
    // Question -> concept map comes from the public questions API;
    // answer keys never reach the browser.
    return deriveMistakes({
      attempts: readAttempts(learnerId),
      missionConcept: (missionId) => LEARNING_MISSIONS.find((mission) => mission.id === missionId)?.conceptId ?? null,
      wrongQuestionIds: wrongIds,
      questionConcept: (questionId) => conceptByQuestion.get(questionId) ?? null,
      assessmentAt: record.assessmentResult?.completedAt ?? null,
    });
  }, [learnerId, mistakeTick, conceptByQuestion]);

  const weakConcepts = mistakeConcepts(mistakes);
  const completed = learnerId ? readCompletedMissions(learnerId) : [];

  async function startDaily() {
    if (!daily) return;
    setError("");
    try {
      setQuestions(await fetchPublicQuestions({
        conceptIds: [daily.mission.conceptId],
        count: 3,
        seed: Number(daily.questionSeed),
      }));
      setAnswers({});
      setResult(null);
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : "Questions could not be loaded.");
    }
  }

  async function finishDaily() {
    if (!daily || !learnerId) return;
    const answered = questions
      .filter((question) => answers[question.id])
      .map((question) => ({ questionId: question.id, choiceId: answers[question.id] }));
    if (questions.length === 0 || answered.length < questions.length) return;
    setError("");
    let scored;
    try {
      scored = await submitAssessmentAnswers(answered);
    } catch (finishError) {
      setError(finishError instanceof Error ? finishError.message : "Your answers could not be scored.");
      return;
    }
    const current = readLocalMasteryRecord(learnerId);
    writeLocalMasteryRecord(learnerId, { ...current, mastery: scored.mastery });
    setResult(scored);
    setRecords(recordDailyChallenge(learnerId, {
      dateKey: daily.dateKey,
      missionId: daily.mission.id,
      questionsCorrect: scored.score,
      questionsTotal: scored.total,
      completedAt: new Date().toISOString(),
    }));
    setMistakeTick((value) => value + 1);
  }

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <SectionCard>
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <CalendarCheck size={17} className="text-brand" aria-hidden="true" />
          Daily challenge
        </h2>
        <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted">
          <Flame size={13} className="text-brand" aria-hidden="true" />
          {streak > 0 ? `${streak}-day streak — keep it going.` : "Finish today's challenge to start a streak."}
        </p>
        {daily && (
          <div className="mt-4 space-y-3">
            <p className="text-sm leading-6 text-white/80">
              Today: <strong className="text-ink">{daily.mission.title}</strong>
              {" "}({conceptTitle(daily.mission.conceptId)}) + 3 questions. Same challenge for everyone today.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/arena?mission=${daily.mission.id}`} className="rounded-lg bg-brand px-3.5 py-2.5 text-xs font-bold text-[#171411] hover:bg-brand-dark">
                Open today&apos;s mission
              </Link>
              {!doneToday && questions.length === 0 && (
                <button type="button" onClick={() => void startDaily()} className="rounded-lg border border-brand/50 px-3.5 py-2.5 text-xs font-bold text-brand hover:bg-brand/10">
                  Start 3 questions
                </button>
              )}
            </div>
            {completed.includes(daily.mission.id) && (
              <p className="text-xs text-[#a9d9ad]">Mission already passed — questions still count for today.</p>
            )}
            {doneToday && !result && (
              <p role="status" className="rounded-lg border border-[#35543a] bg-[#14231a] px-3 py-2.5 text-xs leading-5 text-[#a9d9ad]">
                Today's challenge is done — {doneToday.questionsCorrect}/{doneToday.questionsTotal} questions correct. A new challenge comes tomorrow.
              </p>
            )}
            {error && <p role="alert" className="text-xs text-[#ffb3aa]">{error}</p>}
            {questions.length > 0 && !result && (
              <div className="space-y-4 border-t border-[var(--line)] pt-4">
                {questions.map((question, index) => (
                  <fieldset key={question.id}>
                    <legend className="whitespace-pre-wrap text-sm font-semibold leading-6 text-ink">{index + 1}. {question.prompt}</legend>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {question.choices.map((choice) => (
                        <label key={choice.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-xs ${answers[question.id] === choice.id ? "border-brand/60 text-brand" : "border-[var(--line)] text-white/75"}`}>
                          <input
                            type="radio"
                            name={`daily-${question.id}`}
                            value={choice.id}
                            checked={answers[question.id] === choice.id}
                            onChange={() => setAnswers((current) => ({ ...current, [question.id]: choice.id }))}
                            className="accent-[#e8b96a]"
                          />
                          {choice.text}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
                <button type="button" onClick={() => void finishDaily()} disabled={Object.keys(answers).length < questions.length} className="rounded-lg bg-brand px-4 py-2.5 text-xs font-bold text-[#171411] hover:bg-brand-dark disabled:opacity-50">
                  Finish today&apos;s challenge ({Object.keys(answers).length}/{questions.length} answered)
                </button>
              </div>
            )}
            {result && (
              <p role="status" className="rounded-lg border border-[#35543a] bg-[#14231a] px-3 py-2.5 text-xs leading-5 text-[#a9d9ad]">
                Done for today — {result.score}/{result.total} correct.
              </p>
            )}
          </div>
        )}
      </SectionCard>

      <SectionCard>
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <History size={17} className="text-brand" aria-hidden="true" />
          Learn from your mistakes
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          From your recent submits and check-in.
        </p>
        {mistakes.length === 0 ? (
          <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm leading-6 text-muted">
            No mistakes recorded yet. Submit a mission or take the check-in — anything you get wrong will come back here for practice.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {weakConcepts.length > 0 && (
              <p className="text-xs text-muted">
                Most mistakes in: <strong className="text-ink">{weakConcepts.slice(0, 3).map(conceptTitle).join(", ")}</strong>
              </p>
            )}
            <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {mistakes.slice(0, 8).map((mistake) => {
                const mission = mistake.kind === "mission"
                  ? LEARNING_MISSIONS.find((item) => item.id === mistake.id)
                  : null;
                return (
                  <li key={`${mistake.kind}-${mistake.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {mission ? mission.title : `Check-in question (${mistake.conceptId ? conceptTitle(mistake.conceptId) : "concept"})`}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">{mistake.detail}</p>
                    </div>
                    {mission ? (
                      <Link href={`/arena?mission=${mission.id}`} className="rounded-lg border border-brand/50 px-3 py-2 text-xs font-bold text-brand hover:bg-brand/10">
                        Try again
                      </Link>
                    ) : (
                      <Link href="/practice" className="rounded-lg border border-brand/50 px-3 py-2 text-xs font-bold text-brand hover:bg-brand/10">
                        Practise
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
            {weakConcepts[0] && (
              <Link href={`/learn/${weakConcepts[0]}`} className="inline-block text-xs font-bold text-brand hover:text-brand-dark">
                Read the {conceptTitle(weakConcepts[0])} notes again first →
              </Link>
            )}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
