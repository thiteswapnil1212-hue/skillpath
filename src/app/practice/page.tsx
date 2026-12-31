"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { SectionCard } from "@/components/ui/section-card";
import { CONCEPT_TITLES, conceptTitle } from "@/data/learning";
import { fetchPublicQuestions, submitAssessmentAnswers } from "@/features/assessments/client-api";
import { resolveLocalLearnerId, readLocalMasteryRecord, writeLocalMasteryRecord } from "@/features/assessments/local-mastery-store";
import type { AssessmentQuestion, AssessmentResult } from "@/types/domain";

const CONCEPT_IDS = Object.keys(CONCEPT_TITLES);
const COUNTS = [6, 12, 18];

/**
 * Custom practice builder (F12): choose concepts and a question count,
 * drawn from the real check-in bank. Scored with explanations; mastery
 * estimates update locally. No rank or percentile — there is no cohort.
 */
export default function PracticePage() {
  const [selected, setSelected] = useState<string[]>(CONCEPT_IDS);
  const [count, setCount] = useState(12);
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const available = useMemo(() => selected.length * 5, [selected]);

  function toggle(conceptId: string) {
    setSelected((current) => current.includes(conceptId) ? current.filter((id) => id !== conceptId) : [...current, conceptId]);
  }

  async function start() {
    setBusy(true);
    setError("");
    try {
      setQuestions(await fetchPublicQuestions({ conceptIds: selected, count }));
      setAnswers({});
      setResult(null);
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : "Questions could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    const answered = questions
      .filter((question) => answers[question.id])
      .map((question) => ({ questionId: question.id, choiceId: answers[question.id] }));
    if (answered.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const learnerId = resolveLocalLearnerId();
      const current = readLocalMasteryRecord(learnerId);
      const scored = await submitAssessmentAnswers(answered);
      writeLocalMasteryRecord(learnerId, { ...current, mastery: scored.mastery });
      setResult(scored);
    } catch (finishError) {
      setError(finishError instanceof Error ? finishError.message : "Your answers could not be scored.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageLayout>
      <PageIntro
        eyebrow="Custom practice"
        title="Practice only what you choose."
        description="Pick concepts and a question count. Every answer comes with an explanation."
      />
      <SectionCard>
        <h2 className="text-base font-bold text-ink">1 · Choose concepts</h2>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Concepts to practise">
          {CONCEPT_IDS.map((conceptId) => (
            <button
              key={conceptId}
              type="button"
              aria-pressed={selected.includes(conceptId)}
              onClick={() => toggle(conceptId)}
              className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition ${selected.includes(conceptId) ? "border-brand/60 text-brand" : "border-[var(--line)] text-muted hover:border-brand/40"}`}
            >
              {conceptTitle(conceptId)}
            </button>
          ))}
        </div>
        <h2 className="mt-6 text-base font-bold text-ink">2 · How many questions?</h2>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Question count">
          {COUNTS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={count === option}
              onClick={() => setCount(option)}
              className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition ${count === option ? "border-brand/60 text-brand" : "border-[var(--line)] text-muted hover:border-brand/40"}`}
            >
              {option} questions
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs leading-5 text-muted">
          {selected.length === 0
            ? "Choose at least one concept to start."
            : `Up to ${available} questions available for the chosen concepts; you will get ${Math.min(count, available)}.`}
        </p>
        <button
          type="button"
          onClick={() => void start()}
          disabled={selected.length === 0}
          className="mt-4 rounded-lg bg-brand px-4 py-3 text-sm font-bold text-[#171411] transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? "Loading…" : "Start practice"}
        </button>
        {error && <p role="alert" className="mt-3 text-sm text-[#ffb3aa]">{error}</p>}
      </SectionCard>

      {questions.length > 0 && !result && (
        <SectionCard className="mt-5">
          <h2 className="text-base font-bold text-ink">Your practice set</h2>
          <div className="mt-4 space-y-6">
            {questions.map((question, index) => (
              <fieldset key={question.id}>
                <legend className="text-sm font-semibold leading-6 text-ink">
                  {index + 1}. <span className="text-muted">({conceptTitle(question.conceptId)})</span>
                </legend>
                <pre className="mt-1 whitespace-pre-wrap break-words font-sans text-sm leading-6 text-muted">{question.prompt}</pre>
                <div className="mt-2 flex flex-wrap gap-2">
                  {question.choices.map((choice) => (
                    <label key={choice.id} className={`cursor-pointer rounded-full border px-3.5 py-2 text-xs font-semibold transition ${answers[question.id] === choice.id ? "border-brand/60 text-brand" : "border-[var(--line)] text-muted hover:border-brand/40"}`}>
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
          <button type="button" onClick={() => void finish()} className="mt-5 rounded-lg bg-brand px-4 py-3 text-sm font-bold text-[#171411] transition hover:bg-brand-dark">
            Check my answers
          </button>
        </SectionCard>
      )}

      {result && (
        <SectionCard className="mt-5">
          <h2 className="text-lg font-bold text-ink">You scored {result.score} of {result.total}</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            Read the explanations, then practise the idea in the arena.
          </p>
          <div className="mt-5 space-y-3">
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
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => void start()} className="rounded-lg border border-brand/40 px-4 py-3 text-sm font-bold text-brand transition hover:bg-brand/10">
              New practice set
            </button>
            <Link href="/arena" className="rounded-lg border border-[var(--line)] px-4 py-3 text-sm font-bold text-ink transition hover:border-brand/50">
              Open the arena
            </Link>
          </div>
        </SectionCard>
      )}
    </PageLayout>
  );
}
