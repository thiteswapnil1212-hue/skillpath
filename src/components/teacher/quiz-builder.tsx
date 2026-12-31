"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, ListChecks, RefreshCw } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import { CONCEPT_TITLES, conceptTitle } from "@/data/learning";
import type { ApiResponse } from "@/types/api";
import { upsertLocalQuiz } from "@/features/teacher-portal/published-quiz-local";

const CONCEPT_IDS = Object.keys(CONCEPT_TITLES);
const DIFFICULTIES = [
  { id: "starter", label: "Starter" },
  { id: "developing", label: "Developing" },
  { id: "stretch", label: "Stretch" },
] as const;

type PreviewQuestion = {
  id: string;
  prompt: string;
  choices: Array<{ id: string; text: string }>;
  conceptId: string;
  difficulty?: string;
};

export function QuizBuilder() {
  const [concepts, setConcepts] = useState<string[]>(["loops"]);
  const [difficulties, setDifficulties] = useState<string[]>(["starter", "developing", "stretch"]);
  const [count, setCount] = useState(5);
  const [stage, setStage] = useState<"diagnostic" | "practice">("diagnostic");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("Programming");
  const [topic, setTopic] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [classesState, setClassesState] = useState<"loading" | "ready" | "error">("loading");
  // "" = not chosen yet. Publishing requires an explicit audience so a
  // failed class fetch can never silently widen a quiz to everyone.
  const [classId, setClassId] = useState("");
  const [audienceChosen, setAudienceChosen] = useState(false);
  const savePending = useRef(false);
  const [preview, setPreview] = useState<PreviewQuestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [classesError, setClassesError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/teacher/classes", { cache: "no-store" })
      .then((response) => response.json() as Promise<ApiResponse<{ classes: Array<{ id: string; name: string }> }>>)
      .then((payload) => {
        if (!active) return;
        if (payload.ok) { setClasses(payload.data.classes); setClassesState("ready"); }
        else {
          setClassesState("error");
          setClassesError("Your classes could not be loaded, so class targeting is unavailable. Publishing requires explicitly choosing Everyone until classes load.");
        }
      })
      .catch(() => {
        if (!active) return;
        setClassesState("error");
        setClassesError("Your classes could not be loaded, so class targeting is unavailable. Publishing requires explicitly choosing Everyone until classes load.");
      });
    return () => { active = false; };
  }, []);

  function toggle(list: string[], value: string, apply: (next: string[]) => void) {
    apply(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
    setPreview([]);
  }

  async function loadPreview() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const params = new URLSearchParams({
        concepts: concepts.join(","),
        difficulties: difficulties.join(","),
        count: String(count),
      });
      const response = await fetch(`/api/teacher/quiz-builder?${params.toString()}`, { cache: "no-store" });
      const payload = await response.json() as ApiResponse<{ questions: PreviewQuestion[] }>;
      if (!response.ok || !payload.ok) throw new Error(payload.ok ? "Preview could not be loaded." : payload.error.message);
      setPreview(payload.data.questions);
      if (payload.data.questions.length === 0) setMessage("No bank questions match that mix yet. Add a concept or difficulty.");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Preview could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  async function save(status: "draft" | "published") {
    if (savePending.current) return;
    if (status === "published" && !audienceChosen) {
      setError("Choose who can see this quiz before publishing — a class, or Everyone.");
      return;
    }
    savePending.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/teacher/quiz-builder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          subject: subject.trim(),
          topic: topic.trim() || concepts.map(conceptTitle).join(", "),
          learningStage: stage,
          status,
          questionIds: preview.map((question) => question.id),
          classIds: classId ? [classId] : [],
          ...(dueDate ? { dueAt: new Date(`${dueDate}T23:59:59`).toISOString() } : {}),
        }),
      });
      const payload = await response.json() as ApiResponse<{ id: string; title: string; status: string; questionCount: number; storage: "database" | "demo"; subject: string; topic: string; dueAt: string | null; questionIds: string[] }>;
      if (!response.ok || !payload.ok) throw new Error(payload.ok ? "Quiz could not be saved." : payload.error.message);
      if (payload.data.storage === "demo") {
        // No database yet: keep a public-fields-only record on this browser
        // so the quiz shows in Published assignments. No answer keys here.
        upsertLocalQuiz({
          id: payload.data.id,
          title: payload.data.title,
          subject: payload.data.subject,
          topic: payload.data.topic,
          questionCount: payload.data.questionCount,
          questionIds: payload.data.questionIds,
          status,
          dueAt: payload.data.dueAt,
          createdAt: new Date().toISOString(),
        });
      }
      setMessage(payload.data.storage === "demo"
        ? status === "published"
          ? `Demo only: "${payload.data.title}" saved in this demo browser only (${payload.data.questionCount} questions) — students cannot see it until it is published from a real teacher account.`
          : `Demo only: "${payload.data.title}" saved as a demo draft in this demo browser only (${payload.data.questionCount} questions). Real students will not see it.`
        : status === "published"
          ? `"${payload.data.title}" published with ${payload.data.questionCount} questions.`
          : `"${payload.data.title}" saved as a draft with ${payload.data.questionCount} questions. Find it in the assignment studio drafts.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Quiz could not be saved.");
    } finally {
      savePending.current = false;
      setBusy(false);
    }
  }

  const publishCountValid = stage === "diagnostic"
    ? preview.length >= 4 && preview.length <= 5
    : preview.length >= 6 && preview.length <= 7;
  const canSave = preview.length > 0 && title.trim().length > 0 && subject.trim().length > 0 && !busy;

  return (
    <SectionCard>
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><ListChecks size={18} /></span>
        <div>
          <h2 className="text-lg font-bold text-ink">Quiz builder</h2>
          <p className="mt-1 text-xs leading-5 text-muted">Build a quiz by concept and difficulty. Students see questions only — answers stay hidden.</p>
        </div>
      </div>

      <fieldset className="mt-4">
        <legend className="text-[10px] font-bold uppercase tracking-[.12em] text-muted">Concepts</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {CONCEPT_IDS.map((conceptId) => (
            <button key={conceptId} type="button" aria-pressed={concepts.includes(conceptId)} onClick={() => toggle(concepts, conceptId, setConcepts)} className={`rounded-lg border px-3 py-2.5 text-xs font-semibold ${concepts.includes(conceptId) ? "border-brand bg-brand-soft text-brand" : "border-[var(--line)] text-white/70 hover:border-brand"}`}>
              {conceptTitle(conceptId)}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 flex flex-wrap items-end gap-4">
        <fieldset>
          <legend className="text-[10px] font-bold uppercase tracking-[.12em] text-muted">Difficulty</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {DIFFICULTIES.map((level) => (
              <button key={level.id} type="button" aria-pressed={difficulties.includes(level.id)} onClick={() => toggle(difficulties, level.id, setDifficulties)} className={`rounded-lg border px-3 py-2.5 text-xs font-semibold ${difficulties.includes(level.id) ? "border-brand bg-brand-soft text-brand" : "border-[var(--line)] text-white/70 hover:border-brand"}`}>
                {level.label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="text-xs text-muted">Questions
          <select value={count} onChange={(event) => { setCount(Number(event.target.value)); setPreview([]); }} className="ml-2 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-2.5 text-xs font-semibold text-ink">
            {[4, 5, 6, 7, 10].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted">Stage
          <select value={stage} onChange={(event) => setStage(event.target.value as "diagnostic" | "practice")} className="ml-2 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-2.5 text-xs font-semibold text-ink">
            <option value="diagnostic">Diagnostic (publish 4–5)</option>
            <option value="practice">Follow-up practice (publish 6–7)</option>
          </select>
        </label>
        <button type="button" disabled={busy || concepts.length === 0 || difficulties.length === 0} onClick={() => void loadPreview()} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-xs font-bold text-[#171411] hover:bg-brand-dark disabled:opacity-50">
          <Eye size={13} />Preview quiz
        </button>
      </div>

      {preview.length > 0 && (
        <ol className="mt-4 space-y-3 border-t border-[var(--line)] pt-4">
          {preview.map((question, index) => (
            <li key={question.id} className="rounded-xl border border-[var(--line)] bg-black/20 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Q{index + 1} · {conceptTitle(question.conceptId)}{question.difficulty ? ` · ${question.difficulty}` : ""}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-ink">{question.prompt}</p>
              <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                {question.choices.map((choice) => <li key={choice.id} className="text-xs text-white/70">{choice.id}. {choice.text}</li>)}
              </ul>
            </li>
          ))}
        </ol>
      )}

      {preview.length > 0 && (
        <div className="mt-4 grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
          <label className="text-xs text-muted">Quiz title
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="e.g. Loops check-in — Week 3" className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0b0d0f] px-3 py-2.5 text-sm text-ink outline-none focus:border-brand" />
          </label>
          <label className="text-xs text-muted">Subject
            <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={120} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0b0d0f] px-3 py-2.5 text-sm text-ink outline-none focus:border-brand" />
          </label>
          <label className="text-xs text-muted">Topic (optional)
            <input value={topic} onChange={(event) => setTopic(event.target.value)} maxLength={120} placeholder="Defaults to the chosen concepts" className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0b0d0f] px-3 py-2.5 text-sm text-ink outline-none focus:border-brand" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-muted">Class
              <select value={audienceChosen ? classId : "__unselected"} onChange={(event) => { setAudienceChosen(true); setClassId(event.target.value === "__everyone" ? "" : event.target.value); }} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-2.5 text-xs font-semibold text-ink">
                <option value="__unselected" disabled>{classesState === "loading" ? "Loading classes…" : classesState === "error" ? "Classes could not be loaded — choose Everyone explicitly or retry" : "Choose audience"}</option>
                <option value="__everyone">Everyone</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="text-xs text-muted">Due date (optional)
              <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0b0d0f] px-3 py-2.5 text-sm text-ink outline-none focus:border-brand" />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button type="button" disabled={!canSave} onClick={() => void save("draft")} className="rounded-lg border border-[var(--line)] px-4 py-2.5 text-xs font-semibold text-white/75 hover:border-brand disabled:opacity-50">Save as draft</button>
            <button type="button" disabled={!canSave || !publishCountValid || !audienceChosen} onClick={() => void save("published")} className="rounded-lg bg-brand px-4 py-2.5 text-xs font-bold text-[#171411] hover:bg-brand-dark disabled:opacity-50">Publish quiz</button>
            <button type="button" disabled={busy} onClick={() => void loadPreview()} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2.5 text-xs font-semibold text-white/75 hover:border-brand disabled:opacity-50"><RefreshCw size={13} />Shuffle questions</button>
            {!publishCountValid && <p className="text-xs text-muted">Publishing needs {stage === "diagnostic" ? "4–5" : "6–7"} questions for this stage — adjust the count and preview again, or save as a draft.</p>}
          </div>
        </div>
      )}

      {classesError && <p role="alert" className="mt-3 text-xs leading-5 text-[#ffb3aa]">{classesError}</p>}
      {message && <p role="status" className="mt-3 text-xs leading-5 text-[#e8bd64]">{message}</p>}
      {error && <p role="alert" className="mt-3 text-xs leading-5 text-[#ffb3aa]">{error}</p>}
    </SectionCard>
  );
}
