// Browser-local record of quizzes published while no database is connected
// (teacher demo mode). Public fields only — ids, title, concepts, due date.
// Answer keys are never stored here; they stay on the server.
export interface LocalPublishedQuiz {
  id: string;
  title: string;
  subject: string;
  topic: string;
  questionCount: number;
  questionIds: string[];
  status: "published" | "draft" | "archived";
  dueAt: string | null;
  createdAt: string;
}

const STORAGE_KEY = "skillpath:teacher-local-quizzes";
export const LOCAL_QUIZZES_EVENT = "skillpath:teacher-local-quizzes-changed";

export function loadLocalQuizzes(): LocalPublishedQuiz[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is LocalPublishedQuiz =>
      Boolean(item && typeof item === "object" && typeof (item as LocalPublishedQuiz).id === "string" && typeof (item as LocalPublishedQuiz).title === "string"));
  } catch {
    return [];
  }
}

function saveLocalQuizzes(quizzes: LocalPublishedQuiz[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(quizzes));
  } catch {
    // Storage full/blocked: the quiz still exists server-side for this session.
  }
  window.dispatchEvent(new Event(LOCAL_QUIZZES_EVENT));
}

export function upsertLocalQuiz(quiz: LocalPublishedQuiz): void {
  saveLocalQuizzes([quiz, ...loadLocalQuizzes().filter((item) => item.id !== quiz.id)]);
}

export function updateLocalQuiz(id: string, patch: Partial<LocalPublishedQuiz>): void {
  saveLocalQuizzes(loadLocalQuizzes().map((item) => (item.id === id ? { ...item, ...patch } : item)));
}

export function duplicateLocalQuiz(quiz: LocalPublishedQuiz): LocalPublishedQuiz {
  const copy: LocalPublishedQuiz = {
    ...quiz,
    id: `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    title: `${quiz.title} (copy)`,
    status: "draft",
    createdAt: new Date().toISOString(),
  };
  upsertLocalQuiz(copy);
  return copy;
}
