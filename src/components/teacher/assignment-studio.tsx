"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Check, FilePlus2, FileText, LoaderCircle, Send, Upload, WandSparkles, X } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import {
  personalizeDraftQuestions,
  type DraftQuestion,
  type LearningStage,
  type QuestionDifficulty,
  type TeacherAssignment,
} from "@/features/teacher-portal/question-drafts";
import type { ApiResponse } from "@/types/api";
import type { GeneratedQuestion, TeacherQuizSet, VisualExplanation } from "@/features/teacher-portal/contracts";
import { draftQuestionsFromNotes } from "@/features/teacher-portal/local-question-drafts";
import { assignmentDueStatus } from "@/features/teacher-analytics/insights";
import { WhatsAppShareButton } from "@/components/teacher/whatsapp-share";
import { assignmentShareText } from "@/features/growth/helpers";
import {
  duplicateLocalQuiz,
  loadLocalQuizzes,
  updateLocalQuiz,
  LOCAL_QUIZZES_EVENT,
  type LocalPublishedQuiz,
} from "@/features/teacher-portal/published-quiz-local";

const difficultyOptions: QuestionDifficulty[] = ["foundation", "intermediate", "advanced"];
const textDocumentPattern = /\.(txt|md|markdown|csv|js|jsx|ts|tsx|py|java|c|cc|cpp|cs|go|rs|rb|php|html|css|json|sql)$/i;
const presentationPattern = /\.pptx$/i;

export function AssignmentStudio() {
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [localQuizzes, setLocalQuizzes] = useState<LocalPublishedQuiz[]>([]);
  const [assignmentId, setAssignmentId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [topicId, setTopicId] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [learningStage, setLearningStage] = useState<LearningStage>("diagnostic");
  const [content, setContent] = useState("");
  const [questions, setQuestions] = useState<DraftQuestion[]>([]);
  const [visualExplanation, setVisualExplanation] = useState<VisualExplanation | null>(null);
  const [classes, setClasses] = useState<Array<{ id: string; name: string; inviteCode: string }>>([]);
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [classesState, setClassesState] = useState<"loading" | "ready" | "error">("loading");
  const [audienceConfirmed, setAudienceConfirmed] = useState(false);
  const savePending = useRef(false);
  const [dueDate, setDueDate] = useState("");
  const [submissionCounts, setSubmissionCounts] = useState<Record<string, { submissions: number; learners: number }>>({});
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);

  function showMessage(text: string, isError = false) {
    setMessage(text);
    setMessageError(isError);
  }
  const [direction, setDirection] = useState("");
  const [personalizationDifficulty, setPersonalizationDifficulty] = useState<QuestionDifficulty>("intermediate");
  const generationPreference = "auto";
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [selectedPdfName, setSelectedPdfName] = useState("");
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [generationSeconds, setGenerationSeconds] = useState(0);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [localDrafted, setLocalDrafted] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  useEffect(() => {
    if (!generatingPdf) return;
    const timer = window.setInterval(() => setGenerationSeconds((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, [generatingPdf]);

  useEffect(() => {
    const refreshLocal = () => setLocalQuizzes(loadLocalQuizzes());
    refreshLocal();
    window.addEventListener(LOCAL_QUIZZES_EVENT, refreshLocal);
    return () => window.removeEventListener(LOCAL_QUIZZES_EVENT, refreshLocal);
  }, []);
  useEffect(() => {
    const toDraft = (question: GeneratedQuestion): DraftQuestion => ({
      id: question.id, prompt: question.prompt, answer: question.correctAnswer, source: question.source.excerpt,
      difficulty: question.difficulty, conceptId: question.conceptId, options: question.options, explanation: question.explanation,
      sourceDocumentId: question.source.documentId, sourcePage: question.source.page,
      reviewStatus: question.reviewStatus, generationStatus: question.generationStatus,
    });
    const refresh = async () => {
      try {
        const response = await fetch("/api/teacher/assignments", { cache: "no-store" });
        const payload = await response.json() as ApiResponse<TeacherQuizSet[]>;
        if (!response.ok || !payload.ok) throw new Error("server unavailable");
        setAssignments(payload.data.map((assignment) => ({ id: assignment.id, topicId: assignment.topicId, title: assignment.title, subject: assignment.subject, topic: assignment.topic, content: assignment.instructions, questions: assignment.questions.map(toDraft), status: assignment.status === "published" ? "published" : assignment.status === "archived" ? "archived" : "draft", learningStage: assignment.learningStage, createdAt: assignment.createdAt, publishedAt: assignment.publishedAt, dueAt: assignment.dueAt, visualExplanation: assignment.visualExplanation, classIds: assignment.classIds ?? [] })));
      } catch {
        setAssignments([]);
        showMessage("Saved assignments are unavailable right now. You can still prepare a draft and try again.", true);
      }
    };
    const loadClasses = async () => {
      try {
        const response = await fetch("/api/teacher/classes", { cache: "no-store" });
        const payload = await response.json() as ApiResponse<{ classes: Array<{ id: string; name: string; inviteCode: string }> }>;
        if (response.ok && payload.ok) { setClasses(payload.data.classes); setClassesState("ready"); }
        else setClassesState("error");
      } catch {
        setClassesState("error");
      }
    };
    void loadClasses();
    const loadSubmissions = async () => {
      try {
        const response = await fetch("/api/teacher/analytics", { cache: "no-store" });
        const payload = await response.json() as ApiResponse<{ students: Array<{ student: { id: string }; attempts: Array<{ assignmentId?: string }> }> }>;
        if (!response.ok || !payload.ok) return;
        const counts: Record<string, { submissions: number; learners: Set<string> }> = {};
        for (const item of payload.data.students) {
          for (const attempt of item.attempts) {
            if (!attempt.assignmentId) continue;
            const entry = counts[attempt.assignmentId] ?? { submissions: 0, learners: new Set<string>() };
            entry.submissions += 1;
            entry.learners.add(item.student.id);
            counts[attempt.assignmentId] = entry;
          }
        }
        setSubmissionCounts(Object.fromEntries(Object.entries(counts).map(([id, entry]) => [id, { submissions: entry.submissions, learners: entry.learners.size }])));
      } catch {
        // Submission counts are a nicety; the studio works without them.
      }
    };
    void loadSubmissions();
    const initialRefresh = window.setTimeout(() => void refresh(), 0);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearTimeout(initialRefresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  function personalizeQuestions() {
    if (questions.length === 0) {
      showMessage("Generate question drafts first, then add a direction to personalize them.", true);
      return;
    }
    setQuestions((current) => personalizeDraftQuestions(current, direction, personalizationDifficulty));
    showMessage("Questions personalized. Review the wording and answers before adding the kit.");
  }

  async function processContentFiles(files: File[]) {
    if (files.length === 0) return;
    const supportedFiles = files.filter((file) => file.type === "application/pdf"
      || file.type.startsWith("text/")
      || /\.pdf$/i.test(file.name)
      || presentationPattern.test(file.name)
      || textDocumentPattern.test(file.name));
    if (supportedFiles.length === 0) {
      showMessage("Drop a course file or your notes here.", true);
      return;
    }
    setSelectedFiles(supportedFiles);
    const firstDocument = supportedFiles.find((file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf") || presentationPattern.test(file.name) || textDocumentPattern.test(file.name));
    setSelectedPdfName(firstDocument?.name ?? "");
    const textFiles = supportedFiles.filter((file) => /text\/(plain|csv|markdown)/.test(file.type) || textDocumentPattern.test(file.name));
    if (textFiles.length > 0) {
      const extractedText = await Promise.all(textFiles.map((file) => file.text()));
      setContent((current) => [current.trim(), ...extractedText].filter(Boolean).join("\n\n"));
    }
    showMessage(firstDocument
      ? `${supportedFiles.length} file${supportedFiles.length === 1 ? "" : "s"} selected. Choose a document below, then generate questions from it.`
      : `${supportedFiles.length} text file${supportedFiles.length === 1 ? "" : "s"} added to the teaching content.`);
  }

  async function handleContentFiles(event: React.ChangeEvent<HTMLInputElement>) {
    await processContentFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  }

  function handleContentDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingFiles(false);
    void processContentFiles(Array.from(event.dataTransfer.files));
  }

  function handleContentPaste(event: React.ClipboardEvent<HTMLDivElement>) {
    const clipboardFiles = Array.from(event.clipboardData.files);
    if (clipboardFiles.length > 0) {
      event.preventDefault();
      void processContentFiles(clipboardFiles);
      return;
    }
    const pastedText = event.clipboardData.getData("text/plain").trim();
    if (pastedText) {
      event.preventDefault();
      setContent((current) => [current.trim(), pastedText].filter(Boolean).join("\n\n"));
      showMessage("Pasted teaching notes into the content area.");
    }
  }

  async function generateQuestionsFromMaterial() {
    const selectedFile = selectedFiles.find((item) => item.name === selectedPdfName);
    const file = selectedFile ?? (content.trim() ? new File([content], "pasted-notes.txt", { type: "text/plain" }) : null);
    if (!file) {
      showMessage("Add or paste some teaching material first.", true);
      return;
    }
    setGeneratingPdf(true);
    setGenerationSeconds(0);
    setGenerationFailed(false);
    setLocalDrafted(false);
    // Approved drafts survive generation: clearing here destroyed the
    // teacher's reviewed work before the request even succeeded.
    showMessage("Preparing your notes for question generation…");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("direction", direction);
      form.append("subject", subject);
      form.append("topic", topic);
      form.append("difficulty", personalizationDifficulty);
      form.append("generationPreference", generationPreference);
      form.append("learningStage", learningStage);
      form.append("count", learningStage === "diagnostic" ? "5" : "7");
      const response = await fetch("/api/teacher/questions", { method: "POST", body: form, signal: AbortSignal.timeout(240_000) });
      const payload = await response.json() as ApiResponse<{ questions: GeneratedQuestion[]; requestedCount: number; visualExplanation: VisualExplanation | null; sourceFile: string; difficulty: QuestionDifficulty; generationProvider: "gemini" | "ollama"; retrieval: { chunks: Array<{ id: string; page: number | null; excerpt: string }> } }>;
      if (!response.ok || !payload.ok) throw new Error(payload.ok ? "Questions could not be created right now." : payload.error.message);
      const generatedQuestions = payload.data.questions.map((question) => ({ id: question.id, prompt: question.prompt, answer: question.correctAnswer, source: question.source.excerpt, difficulty: question.difficulty, options: question.options, explanation: question.explanation, sourceDocumentId: question.source.documentId, sourcePage: question.source.page, reviewStatus: "draft" as const, generationStatus: question.generationStatus }));
      setQuestions((current) => {
        const approved = current.filter((question) => question.reviewStatus === "reviewed" || question.reviewStatus === "published");
        const approvedPrompts = new Set(approved.map((question) => question.prompt.trim().toLowerCase()));
        return [...approved, ...generatedQuestions.filter((question) => !approvedPrompts.has(question.prompt.trim().toLowerCase()))];
      });
      setLocalDrafted(false);
      setVisualExplanation(payload.data.visualExplanation);
      setContent((current) => current || `Questions generated from ${payload.data.sourceFile}.`);
      setGenerationFailed(false);
      const questionCount = payload.data.questions.length;
      const questionCountLabel = questionCount < payload.data.requestedCount ? `${questionCount} of ${payload.data.requestedCount} requested` : `${questionCount}`;
      const evidenceSectionCount = payload.data.retrieval.chunks.length;
      showMessage(`Created ${questionCountLabel} drafts from ${payload.data.sourceFile} from ${evidenceSectionCount} sections of your notes. Review and approve the questions before publishing.`);
    } catch (error) {
      setGenerationFailed(true);
      showMessage(error instanceof Error ? error.message : "Questions could not be created from this material.", true);
    } finally {
      setGeneratingPdf(false);
    }
  }

  function draftWithoutAi() {
    const count = learningStage === "diagnostic" ? 5 : 7;
    const drafts = draftQuestionsFromNotes(content, count, personalizationDifficulty);
    if (drafts.length === 0) {
      showMessage("No question-ready sentences were found in the notes. Add substantive sentences with specific terms, numbers, or concepts and try again.", true);
      return;
    }
    setQuestions((current) => {
      const approved = current.filter((question) => question.reviewStatus === "reviewed" || question.reviewStatus === "published");
      const approvedPrompts = new Set(approved.map((question) => question.prompt.trim().toLowerCase()));
      return [...approved, ...drafts.filter((question) => !approvedPrompts.has(question.prompt.trim().toLowerCase()))];
    });
    setVisualExplanation(null);
    setGenerationFailed(false);
    setLocalDrafted(true);
    showMessage(`Drafted ${drafts.length} questions. Review every answer and source, then approve before publishing.`);
  }

  function updateQuestion(id: string, patch: Partial<DraftQuestion>) {
    const needsApprovalReset = Object.keys(patch).some((key) => key !== "reviewStatus" && key !== "generationStatus");
    setQuestions((current) => current.map((question) => question.id === id
      ? { ...question, ...patch, ...(needsApprovalReset ? { generationStatus: "needs-review" as const, reviewStatus: "draft" as const } : {}) }
      : question));
  }

  function approveQuestion(id: string) {
    setQuestions((current) => current.map((question) => question.id === id
      // Approval records the teacher's review only; it must not
      // fabricate a "grounded" generation status the source check
      // never established.
      ? { ...question, reviewStatus: "reviewed" }
      : question));
  }

  async function saveAssignment(status: "draft" | "published", questionList = questions, visualGuide = visualExplanation): Promise<boolean> {
    if (savePending.current) return false;
    if (status === "published" && !audienceConfirmed) {
      showMessage("Choose who can see this assignment before publishing — selected classes, or Everyone explicitly.", true);
      return false;
    }
    savePending.current = true;
    try {
      return await saveAssignmentOnce(status, questionList, visualGuide);
    } finally {
      savePending.current = false;
    }
  }

  async function saveAssignmentOnce(status: "draft" | "published", questionList = questions, visualGuide = visualExplanation): Promise<boolean> {
    if (!title.trim() || !subject.trim() || !topic.trim() || questionList.length === 0) {
      showMessage("Add a title, subject, topic, and at least one question before saving.", true);
      return false;
    }
    if (status === "published" && (learningStage === "diagnostic" ? questionList.length < 4 || questionList.length > 5 : questionList.length < 6 || questionList.length > 7)) {
      showMessage(learningStage === "diagnostic" ? "A published diagnostic needs 4 to 5 questions. Generate or prepare more questions before publishing." : "A published follow-up set needs 6 to 7 questions. Generate or prepare more questions before publishing.", true);
      return false;
    }
    if (status === "published" && questionList.some((question) => question.reviewStatus !== "reviewed" && question.reviewStatus !== "published")) {
      showMessage("Approve every question after checking its wording, answer, and source before publishing.", true);
      return false;
    }

    const existing = assignments.find((assignment) => assignment.id === assignmentId);
    const existingTopic = assignments.find((item) => item.subject.trim().toLowerCase() === subject.trim().toLowerCase()
      && item.topic.trim().toLowerCase() === topic.trim().toLowerCase());
    const resolvedTopicId = topicId ?? existingTopic?.topicId ?? crypto.randomUUID();
    const assignment: TeacherAssignment = {
      id: assignmentId ?? crypto.randomUUID(),
      topicId: resolvedTopicId,
      title: title.trim(),
      subject: subject.trim(),
      topic: topic.trim(),
      content: content.trim(),
      questions: questionList,
      visualExplanation: visualGuide,
      status,
      learningStage,
      classIds: selectedClassIds,
      ...(dueDate ? { dueAt: new Date(`${dueDate}T23:59:59`).toISOString() } : {}),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      ...(selectedFiles.length > 0 ? { sourceFiles: selectedFiles.map((file) => file.webkitRelativePath || file.name) } : {}),
      ...(status === "published" ? { publishedAt: new Date().toISOString() } : {}),
    };

    const payloadQuestions = questionList.map((question) => ({
      id: question.id, type: question.options && question.options.length > 1 ? "mcq" : "short-answer", prompt: question.prompt,
      ...(question.options && question.options.length > 1 ? { options: question.options } : {}), correctAnswer: question.answer,
      explanation: question.explanation ?? "Review the supporting source excerpt before using this answer.", subject: subject.trim(), topic: topic.trim(), conceptId: question.conceptId ?? null,
      difficulty: question.difficulty, source: { documentId: question.sourceDocumentId ?? "manual-content", documentName: selectedFiles[0]?.name ?? "Teacher notes", page: question.sourcePage ?? null, excerpt: question.source },
      generationStatus: question.generationStatus ?? "needs-review", reviewStatus: question.reviewStatus ?? "draft",
    }));
    try {
      const response = await fetch("/api/teacher/assignments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: assignment.id, topicId: assignment.topicId, title: assignment.title, subject: assignment.subject, topic: assignment.topic, instructions: assignment.content, learningStage, status, classIds: assignment.classIds ?? [], ...(assignment.dueAt ? { dueAt: assignment.dueAt } : {}), visualExplanation: visualGuide, questions: payloadQuestions }) });
      const payload = await response.json() as ApiResponse<TeacherQuizSet>;
      if (!response.ok || !payload.ok) throw new Error(payload.ok ? "Assignment could not be saved." : payload.error.message);
      setAssignmentId(payload.data.id);
      setTopicId(payload.data.topicId);
      setAssignments((current) => [{ ...assignment, id: payload.data.id, topicId: payload.data.topicId, learningStage, status }, ...current.filter((item) => item.id !== payload.data.id)]);
      showMessage(status === "published" ? "Assignment published to the student portal." : "Draft saved to the server.");
      return true;
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Assignment could not be saved.", true);
      return false;
    }
  }

  async function unpublishAssignment(assignment: TeacherAssignment) {
    try {
      const response = await fetch("/api/teacher/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: assignment.id,
          topicId: assignment.topicId,
          title: assignment.title,
          subject: assignment.subject,
          topic: assignment.topic,
          instructions: assignment.content,
          learningStage: assignment.learningStage ?? "diagnostic",
          status: "draft",
          classIds: assignment.classIds ?? [],
          ...(assignment.dueAt ? { dueAt: assignment.dueAt } : {}),
          visualExplanation: assignment.visualExplanation ?? null,
          questions: assignment.questions.map((question) => ({
            id: question.id,
            type: question.options && question.options.length > 1 ? "mcq" : "short-answer",
            prompt: question.prompt,
            ...(question.options && question.options.length > 1 ? { options: question.options } : {}),
            correctAnswer: question.answer,
            explanation: question.explanation ?? "Review the supporting source excerpt before using this answer.",
            subject: assignment.subject,
            topic: assignment.topic,
            conceptId: question.conceptId ?? null,
            difficulty: question.difficulty,
            source: { documentId: question.sourceDocumentId ?? "manual-content", documentName: "Teacher notes", page: question.sourcePage ?? null, excerpt: question.source },
            generationStatus: question.generationStatus ?? "needs-review",
            reviewStatus: question.reviewStatus === "published" ? "reviewed" : question.reviewStatus ?? "draft",
          })),
        }),
      });
      const payload = await response.json() as ApiResponse<TeacherQuizSet>;
      if (!response.ok || !payload.ok) throw new Error(payload.ok ? "The assignment could not be unpublished." : payload.error.message);
      setAssignments((current) => current.map((item) => item.id === assignment.id ? { ...item, status: "draft" } : item));
      showMessage(`"${assignment.title}" was unpublished and moved to drafts. Students can no longer see it.`);
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "The assignment could not be unpublished.", true);
    }
  }

  async function postAssignmentCopy(assignment: TeacherAssignment, status: "draft" | "archived", titleOverride?: string, keepId = false): Promise<boolean> {
    try {
      const response = await fetch("/api/teacher/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(status === "archived" || keepId ? { id: assignment.id } : {}),
          topicId: assignment.topicId,
          title: titleOverride ?? assignment.title,
          subject: assignment.subject,
          topic: assignment.topic,
          instructions: assignment.content,
          learningStage: assignment.learningStage ?? "diagnostic",
          status,
          classIds: assignment.classIds ?? [],
          ...(assignment.dueAt ? { dueAt: assignment.dueAt } : {}),
          visualExplanation: assignment.visualExplanation ?? null,
          questions: assignment.questions.map((question) => ({
            id: question.id,
            type: question.options && question.options.length > 1 ? "mcq" : "short-answer",
            prompt: question.prompt,
            ...(question.options && question.options.length > 1 ? { options: question.options } : {}),
            correctAnswer: question.answer,
            explanation: question.explanation ?? "Review the supporting source excerpt before using this answer.",
            subject: assignment.subject,
            topic: assignment.topic,
            conceptId: question.conceptId ?? null,
            difficulty: question.difficulty,
            source: { documentId: question.sourceDocumentId ?? "manual-content", documentName: "Teacher notes", page: question.sourcePage ?? null, excerpt: question.source },
            generationStatus: question.generationStatus ?? "needs-review",
            reviewStatus: question.reviewStatus === "published" ? "reviewed" : question.reviewStatus ?? "draft",
          })),
        }),
      });
      const payload = await response.json() as ApiResponse<TeacherQuizSet>;
      if (!response.ok || !payload.ok) throw new Error(payload.ok ? "The assignment could not be saved." : payload.error.message);
      if (status === "archived" || keepId) {
        setAssignments((current) => current.map((item) => item.id === assignment.id ? { ...item, status } : item));
      } else {
        setAssignments((current) => [{ ...assignment, id: payload.data.id, title: titleOverride ?? assignment.title, status: "draft" }, ...current]);
      }
      return true;
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "The assignment could not be saved.", true);
      return false;
    }
  }

  async function duplicateAssignment(assignment: TeacherAssignment) {
    if (await postAssignmentCopy(assignment, "draft", `${assignment.title} (copy)`)) {
      showMessage(`"${assignment.title}" duplicated as a draft. Edit the copy before publishing.`);
    }
  }

  async function archiveAssignment(assignment: TeacherAssignment) {
    if (await postAssignmentCopy(assignment, "archived")) {
      showMessage(`"${assignment.title}" archived. Students can no longer see it; restore it from the archived list.`);
    }
  }

  async function restoreAssignment(assignment: TeacherAssignment) {
    if (await postAssignmentCopy(assignment, "draft", undefined, true)) {
      showMessage(`"${assignment.title}" restored to drafts.`);
    }
  }

  function editDraft(assignment: TeacherAssignment) {
    setAssignmentId(assignment.id);
    setTopicId(assignment.topicId);
    setTitle(assignment.title);
    setSubject(assignment.subject);
    setTopic(assignment.topic);
    setLearningStage(assignment.learningStage ?? "diagnostic");
    setContent(assignment.content);
    setQuestions(assignment.questions);
    setVisualExplanation(assignment.visualExplanation ?? null);
    setSelectedClassIds(assignment.classIds ?? []);
    setAudienceConfirmed(true);
    setDueDate(assignment.dueAt ? assignment.dueAt.slice(0, 10) : "");
    showMessage("Draft loaded for editing.");
  }

  function createFollowUpStage() {
    if (!topicId) return;
    setAssignmentId(null);
    setTitle("");
    setQuestions([]);
    setVisualExplanation(null);
    setSelectedClassIds([]);
    setDueDate("");
    setLearningStage("practice");
    showMessage("Create follow-up questions for this same topic. The topic ID is retained.");
  }

  const published = assignments.filter((assignment) => assignment.status === "published");
  const approvedQuestionCount = questions.filter((question) => question.reviewStatus === "reviewed" || question.reviewStatus === "published").length;
  const validQuestionCount = learningStage === "diagnostic"
    ? questions.length >= 4 && questions.length <= 5
    : questions.length >= 6 && questions.length <= 7;
  const canPublish = Boolean(title.trim() && subject.trim() && topic.trim())
    && validQuestionCount
    && audienceConfirmed
    && approvedQuestionCount === questions.length;
  const publishBlockers: string[] = [];
  if (!title.trim() || !subject.trim() || !topic.trim()) publishBlockers.push("add a title, subject, and topic");
  if (!validQuestionCount) publishBlockers.push(learningStage === "diagnostic" ? "use 4–5 questions for a diagnostic" : "use 6–7 questions for follow-up practice");
  if (approvedQuestionCount !== questions.length) publishBlockers.push(`approve all questions (${approvedQuestionCount}/${questions.length} approved)`);
  if (!audienceConfirmed) publishBlockers.push("choose the audience (classes or Everyone)");

  return (
    <div className="space-y-5">
      <SectionCard className="overflow-hidden border-white/10 bg-[linear-gradient(145deg,rgba(31,36,41,.94),rgba(14,17,20,.98))]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand shadow-[0_0_30px_rgba(232,185,106,.1)]"><FilePlus2 size={18} /></span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-brand">Assignment studio</p>
            <h2 className="mt-1 text-xl font-semibold tracking-[-.03em] text-ink">Create a student assignment</h2>
            <p className="mt-1 text-xs leading-5 text-muted">Upload your notes and generate question drafts first. Add assignment details after the questions are ready, then review and approve them.</p>
          </div>
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-white/10 bg-white/[.03] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.12em] text-white/45">Teacher approval required</span>
        </div>

        {message && <p role={messageError || generationFailed ? "alert" : "status"} aria-live={messageError || generationFailed ? "assertive" : "polite"} className={`mt-4 text-xs leading-5 ${messageError || generationFailed ? "text-[#ffb3aa]" : "text-muted"}`}>{message}</p>}

        <input ref={fileInputRef} type="file" multiple accept=".pdf,.pptx,.txt,.md,.markdown,.csv,.js,.jsx,.ts,.tsx,.py,.java,.c,.cc,.cpp,.cs,.go,.rs,.rb,.php,.html,.css,.json,.sql" className="sr-only" onChange={(event) => void handleContentFiles(event)} />
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload teaching files by dropping them here or opening the file picker"
          aria-describedby="assignment-upload-hint"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") fileInputRef.current?.click(); }}
          onDragEnter={(event) => { event.preventDefault(); setIsDraggingFiles(true); }}
          onDragOver={(event) => { event.preventDefault(); setIsDraggingFiles(true); }}
          onDragLeave={(event) => { if (event.currentTarget === event.target) setIsDraggingFiles(false); }}
          onDrop={handleContentDrop}
          onPaste={handleContentPaste}
          className={`mt-4 cursor-pointer rounded-xl border border-dashed px-4 py-5 text-center transition focus:outline-none focus:ring-2 focus:ring-brand/60 ${isDraggingFiles ? "border-brand bg-brand/[.12]" : "border-white/15 bg-white/[.02] hover:border-brand/50"}`}
        >
          <Upload size={18} className={`mx-auto ${isDraggingFiles ? "text-brand" : "text-white/40"}`} />
          <p className="mt-2 text-xs font-semibold text-white/75">Drop your notes or course file here</p>
          <p id="assignment-upload-hint" className="mt-1 text-[11px] text-muted">or click to choose a PDF, presentation, or text file. AI-generated drafts are labelled and need your approval before publishing.</p>
        </div>

        {selectedFiles.length > 0 && <div className="mt-4 rounded-xl border border-brand/20 bg-brand/[.05] p-4">
          <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-brand">Selected content</p><p className="mt-1 text-[11px] text-muted">Selected files · {selectedFiles.length} file{selectedFiles.length === 1 ? "" : "s"}</p></div><button type="button" aria-label="Clear selected content" onClick={() => { setSelectedFiles([]); setSelectedPdfName(""); }} className="text-white/40 hover:text-white"><X size={15} /></button></div>
          <div className="mt-3 space-y-2">{selectedFiles.map((file) => { const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"); const isPresentation = presentationPattern.test(file.name); const isTextDocument = textDocumentPattern.test(file.name) || file.type.startsWith("text/"); return <button key={`${file.name}-${file.size}`} type="button" onClick={() => (isPdf || isPresentation || isTextDocument) && setSelectedPdfName(file.name)} className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs ${selectedPdfName === file.name ? "border-brand bg-brand-soft text-ink" : "border-white/10 text-white/60"}`}><FileText size={14} className={isPdf || isPresentation || isTextDocument ? "text-brand" : "text-white/35"} /><span className="min-w-0 flex-1 truncate">{file.webkitRelativePath || file.name}</span><span className="text-[10px] text-white/35">{Math.ceil(file.size / 1024)} KB</span></button>; })}</div>
          {selectedPdfName && <p className="mt-3 text-xs text-muted">Ready to generate from <strong className="text-ink">{selectedPdfName}</strong>.</p>}
        </div>}

        <label className="mt-5 block text-xs font-semibold text-white/75">Or paste teaching notes
          <textarea ref={contentRef} value={content} onChange={(event) => setContent(event.target.value)} rows={5} placeholder="Paste notes here, or drop/upload a file above." className="mt-2 w-full resize-y border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm leading-6 text-ink outline-none focus:border-brand" />
        </label>

        <div className="mt-5 rounded-xl border border-white/10 bg-black/15 p-4">
          <p className="text-xs font-bold text-ink">Generate questions from your notes</p>
          <p className="mt-1 text-[11px] leading-5 text-muted">No topic or assignment details are needed yet. The AI will use your notes to draft questions first.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold text-white/75">Question set
              <select value={learningStage} onChange={(event) => setLearningStage(event.target.value as LearningStage)} className="mt-2 w-full border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm text-ink outline-none focus:border-brand">
                <option value="diagnostic">Diagnostic · 5 questions</option>
                <option value="practice">Follow-up practice · 7 questions</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-white/75">Question level
              <select value={personalizationDifficulty} onChange={(event) => setPersonalizationDifficulty(event.target.value as QuestionDifficulty)} className="mt-2 w-full border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm text-ink outline-none focus:border-brand">
                {difficultyOptions.map((difficulty) => <option key={difficulty} value={difficulty}>{difficulty}</option>)}
              </select>
            </label>
          </div>
          <label className="mt-3 block text-xs font-semibold text-white/75">Optional instructions for the AI
            <input value={direction} onChange={(event) => setDirection(event.target.value)} placeholder="e.g. Use beginner-friendly, real-world examples" className="mt-2 w-full border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm text-ink outline-none focus:border-brand" />
          </label>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void generateQuestionsFromMaterial()} disabled={generatingPdf || (!content.trim() && !selectedPdfName)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-[#171411] transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-45"><WandSparkles size={16} /> {generatingPdf ? "Generating questions…" : "Generate questions"}</button>
            {topicId && <button type="button" onClick={createFollowUpStage} className="inline-flex items-center gap-2 border border-[var(--line)] px-3 py-2 text-xs font-semibold text-brand hover:border-brand">Create another stage for this topic</button>}
            {!content.trim() && !selectedPdfName && <span className="text-xs text-muted">Add a file or paste notes to begin.</span>}
          </div>
        </div>

        {generationFailed && <div role="alert" className="mt-4 border border-[#7a3535] bg-[#241719] px-4 py-3 text-sm text-[#ffb3aa]">
          <p className="font-semibold">Question generation failed</p>
          <p className="mt-1 text-xs leading-5">{message}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void generateQuestionsFromMaterial()} disabled={generatingPdf || (!content.trim() && !selectedPdfName)} className="inline-flex items-center gap-2 border border-[#ffb3aa]/40 px-3 py-2 text-xs font-semibold text-[#ffb3aa] hover:bg-[#ffb3aa]/10 disabled:cursor-not-allowed disabled:opacity-50"><WandSparkles size={14} /> Retry generation</button>
            {content.trim() && <button type="button" onClick={draftWithoutAi} disabled={generatingPdf} className="inline-flex items-center gap-2 border border-brand/45 px-3 py-2 text-xs font-semibold text-brand hover:bg-brand/10 disabled:cursor-not-allowed disabled:opacity-50">Draft without AI</button>}
          </div>
        </div>}

        {generatingPdf && <div role="status" aria-live="polite" className="mt-5 overflow-hidden rounded-xl border border-brand/25 bg-brand/[.06] p-4">
          <div className="flex items-start gap-3">
            <LoaderCircle size={19} className="mt-0.5 shrink-0 animate-spin text-brand" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-ink">Creating your question drafts</p>
              <p className="mt-1 text-xs leading-5 text-muted">
                Reading your notes and writing questions.
                {" "}This can take longer for large files.
              </p>
              <p className="mt-2 text-[11px] text-brand">{generationSeconds < 20 ? "Reading your notes…" : "Writing and checking questions…"}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="generation-progress h-full w-1/3 rounded-full bg-brand" /></div>
            </div>
            <span className="shrink-0 text-xs tabular-nums text-muted">{Math.floor(generationSeconds / 60)}:{String(generationSeconds % 60).padStart(2, "0")}</span>
          </div>
          <p className="mt-3 text-[10px] text-white/45">Reading source material · drafting questions · checking answers</p>
        </div>}

        {questions.length > 0 && <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/10 pt-4">
          <span className="text-xs font-semibold text-emerald-300">{questions.length} question drafts are ready</span>
          <button type="button" onClick={personalizeQuestions} className="inline-flex items-center gap-2 border border-[var(--line)] px-3 py-2.5 text-xs font-semibold text-white/75 hover:border-brand"><WandSparkles size={14} /> Personalize questions</button>
        </div>}

        {questions.length > 0 && (
          <div id="generated-questions" className="mt-6 scroll-mt-6 space-y-4">
            <div className="border-b border-white/10 pb-3"><div className="flex flex-wrap items-center gap-3"><h3 className="text-lg font-bold text-ink">Generated question drafts</h3>{localDrafted && <span className="rounded-full border border-brand/30 bg-brand/[.06] px-2.5 py-1 text-[10px] font-bold text-brand">Drafted locally — no AI</span>}</div><p className="mt-1 text-xs text-muted">Add the assignment details below after reviewing the questions.</p></div>
            {questions.map((question, index) => (
              <div key={question.id} style={{ animationDelay: `${Math.min(index * 70, 490)}ms` }} className="question-arrive border border-[var(--line)] bg-[#111518] p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-ink">Question {index + 1}</h3>
                  <label className="sr-only" htmlFor={`difficulty-${question.id}`}>Question {index + 1} difficulty</label>
                  <select id={`difficulty-${question.id}`} value={question.difficulty} onChange={(event) => updateQuestion(question.id, { difficulty: event.target.value as QuestionDifficulty })} className="border border-[var(--line)] bg-[#0b0d0f] px-2 py-2.5 text-xs text-ink">
                    {difficultyOptions.map((difficulty) => <option key={difficulty} value={difficulty}>{difficulty}</option>)}
                  </select>
                </div>
                <label className="block text-xs font-semibold text-white/75">Prompt
                  <textarea value={question.prompt} onChange={(event) => updateQuestion(question.id, { prompt: event.target.value })} rows={2} className="mt-2 w-full border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm leading-5 text-ink outline-none focus:border-brand" />
                </label>
                <label className="mt-3 block text-xs font-semibold text-white/75">Expected answer
                  <input value={question.answer} onChange={(event) => updateQuestion(question.id, { answer: event.target.value })} className="mt-2 w-full border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm text-ink outline-none focus:border-brand" />
                </label>
                <label className="mt-3 block text-xs font-semibold text-white/75">Concept tag <span className="font-normal text-white/40">(used for weak-concept analysis)</span>
                  <input value={question.conceptId ?? ""} onChange={(event) => updateQuestion(question.id, { conceptId: event.target.value.trim() || null })} placeholder="e.g. bfs-queue" className="mt-2 w-full border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm text-ink outline-none focus:border-brand" />
                </label>
                {question.options && <label className="mt-3 block text-xs font-semibold text-white/75">Answer choices <span className="font-normal text-white/40">(one per line)</span>
                  <textarea value={question.options.join("\n")} onChange={(event) => updateQuestion(question.id, { options: event.target.value.split(/\r?\n/).map((option) => option.trim()).filter(Boolean) })} rows={4} className="mt-2 w-full border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm leading-5 text-ink outline-none focus:border-brand" />
                </label>}
                <p className="mt-3 border-l-2 border-brand/50 pl-3 text-xs leading-5 text-muted"><strong className="text-white/70">Source:</strong> {question.source}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                  <span className={`text-[10px] font-bold uppercase tracking-[.1em] ${question.reviewStatus === "reviewed" ? "text-emerald-300" : question.generationStatus === "needs-review" ? "text-amber-300" : "text-white/55"}`}>{question.reviewStatus === "reviewed" ? "Teacher approved" : question.generationStatus === "needs-review" ? "Needs careful review" : "Awaiting teacher approval"}</span>
                  {question.reviewStatus !== "reviewed" && <button type="button" onClick={() => approveQuestion(question.id)} className="border border-brand/40 px-3 py-2.5 text-[11px] font-semibold text-brand hover:bg-brand/10">Approve question</button>}
                </div>
              </div>
            ))}
            <div className="rounded-xl border border-brand/20 bg-brand/[.04] p-4">
              <h3 className="text-sm font-bold text-ink">Add assignment details</h3>
              <p className="mt-1 text-xs leading-5 text-muted">These details are required to save a draft or publish the approved questions to students.</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold text-white/75">Assignment title
                  <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Relational database basics" className="mt-2 w-full border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm text-ink outline-none focus:border-brand" />
                </label>
                <label className="text-xs font-semibold text-white/75">Subject
                  <input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="e.g. Database Management Systems" className="mt-2 w-full border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm text-ink outline-none focus:border-brand" />
                </label>
                <label className="text-xs font-semibold text-white/75">Topic
                  <input value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="e.g. Relational model" className="mt-2 w-full border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm text-ink outline-none focus:border-brand" />
                </label>
                <label className="text-xs font-semibold text-white/75">Due date <span className="font-normal text-white/40">(optional)</span>
                  <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="mt-2 w-full border border-[var(--line)] bg-[#0b0d0f] px-3 py-3 text-sm text-ink outline-none focus:border-brand" />
                </label>
                <fieldset className="sm:col-span-2">
                  <legend className="text-xs font-semibold text-white/75">Publish to <span className="font-normal text-white/40">(choose classes, or Everyone explicitly — publishing never defaults to everyone)</span></legend>
                  {classesState === "loading" && <p className="mt-2 text-xs text-muted">Loading classes…</p>}
                  {classesState === "error" && <p role="alert" className="mt-2 text-xs text-[#ffb3aa]">Classes could not be loaded. Publishing to a class is unavailable until they load; choose Everyone only if that is really intended.</p>}
                  <label className={`mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${audienceConfirmed && selectedClassIds.length === 0 ? "border-brand bg-brand/[.08] text-ink" : "border-[var(--line)] text-white/70"}`}><input type="checkbox" checked={audienceConfirmed && selectedClassIds.length === 0} onChange={(event) => { setAudienceConfirmed(event.target.checked); if (event.target.checked) setSelectedClassIds([]); }} className="accent-[#e8bd64]" />Everyone</label>
                  <div className="mt-2 flex flex-wrap gap-2">{classes.map((item) => {
                    const checked = selectedClassIds.includes(item.id);
                    return <label key={item.id} className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${checked ? "border-brand bg-brand/[.08] text-ink" : "border-[var(--line)] text-white/70"}`}><input type="checkbox" checked={checked} onChange={() => { setAudienceConfirmed(true); setSelectedClassIds((current) => checked ? current.filter((id) => id !== item.id) : [...current, item.id]); }} className="accent-[#e8bd64]" />{item.name}</label>;
                  })}</div>
                </fieldset>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-4">
              <p className="mr-auto text-xs text-muted">Teacher approval: {approvedQuestionCount}/{questions.length} questions</p>
              <button type="button" onClick={() => saveAssignment("draft")} className="inline-flex items-center gap-2 border border-[var(--line)] px-4 py-3 text-sm font-semibold text-ink hover:border-brand"><Check size={15} /> Save draft</button>
              <button type="button" onClick={() => saveAssignment("published")} disabled={!canPublish} className="inline-flex items-center gap-2 bg-brand px-4 py-3 text-sm font-bold text-[#171411] hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-45"><Send size={15} /> Publish approved questions</button>
            </div>
            {!canPublish && <p className="text-[11px] leading-5 text-muted">To publish: {publishBlockers.join(" · ")}.</p>}
            <p className="text-[11px] leading-5 text-muted">Check each question against its source excerpt, confirm the answer and choices, then approve it. Editing a question removes its approval.</p>
          </div>
        )}

        <p className="mt-5 border-t border-[var(--line)] pt-4 text-[11px] leading-5 text-muted">Saved assignments are loaded from the connected workspace. Nothing is shown until it has been saved.</p>
      </SectionCard>

      <SectionCard>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center bg-[#202c3a] text-[#b8d4f0]"><BookOpen size={18} /></span>
            <div><h2 className="text-lg font-bold text-ink">Published assignments</h2><p className="mt-1 text-xs text-muted">Assignments currently visible in the student portal.</p></div>
          </div>
          <a href="#student-progress" className="text-xs font-semibold text-brand hover:text-brand-dark">Review student results</a>
        </div>
        {published.length === 0 && !localQuizzes.some((quiz) => quiz.status === "published" && !assignments.some((item) => item.id === quiz.id)) ? <p className="mt-5 border-t border-[var(--line)] pt-4 text-sm text-muted">Nothing published yet.</p> : (
          <div className="mt-4 divide-y divide-[var(--line)]">
            {published.map((assignment) => {
              const due = assignmentDueStatus(assignment.dueAt);
              const counts = submissionCounts[assignment.id];
              return <div key={assignment.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-2"><div><h3 className="text-sm font-semibold text-ink">{assignment.title}</h3><p className="mt-1 text-xs text-muted">{assignment.subject} · {assignment.topic} · {assignment.questions.length} questions</p><p className={`mt-1 text-[11px] font-semibold ${due.status === "overdue" ? "text-[#ffb3aa]" : due.status === "due-soon" ? "text-[#e8bd64]" : "text-muted"}`}>{due.label}{counts ? ` · ${counts.submissions} submission${counts.submissions === 1 ? "" : "s"} from ${counts.learners} learner${counts.learners === 1 ? "" : "s"}` : " · No submissions recorded yet"}</p></div><div className="flex flex-wrap items-center gap-2"><span className="border border-[#526c55] px-2.5 py-1 text-[10px] font-bold uppercase text-[#a9d9ad]">Published</span><WhatsAppShareButton text={assignmentShareText(assignment.title, due.label)} /><button type="button" onClick={() => editDraft(assignment)} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-white/75 hover:border-brand">Edit</button><button type="button" onClick={() => void duplicateAssignment(assignment)} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-white/75 hover:border-brand">Duplicate</button><button type="button" onClick={() => void archiveAssignment(assignment)} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-white/75 hover:border-brand">Archive</button><button type="button" onClick={() => void unpublishAssignment(assignment)} className="rounded-lg border border-[#b35c53]/50 px-3 py-2 text-xs font-semibold text-[#ffb3aa] hover:bg-[#b35c53]/10">Unpublish</button></div></div>;
            })}
            {localQuizzes.filter((quiz) => quiz.status === "published" && !assignments.some((item) => item.id === quiz.id)).map((quiz) => {
              const due = assignmentDueStatus(quiz.dueAt ?? undefined);
              return <div key={quiz.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-2"><div><h3 className="text-sm font-semibold text-ink">{quiz.title}</h3><p className="mt-1 text-xs text-muted">{quiz.subject} · {quiz.topic} · {quiz.questionCount} questions</p><p className="mt-1 text-[11px] font-semibold text-muted">{due.label} · No submissions recorded yet</p></div><div className="flex flex-wrap items-center gap-2"><span className="border border-[#526c55] px-2.5 py-1 text-[10px] font-bold uppercase text-[#a9d9ad]">Published</span><WhatsAppShareButton text={assignmentShareText(quiz.title, due.label)} /><button type="button" onClick={() => { duplicateLocalQuiz(quiz); showMessage(`"${quiz.title}" duplicated as a draft.`); }} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-white/75 hover:border-brand">Duplicate</button><button type="button" onClick={() => { updateLocalQuiz(quiz.id, { status: "archived" }); showMessage(`"${quiz.title}" archived.`); }} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-white/75 hover:border-brand">Archive</button></div></div>;
            })}
          </div>
        )}
        {assignments.some((assignment) => assignment.status === "draft") && <div className="mt-4 border-t border-[var(--line)] pt-4"><h3 className="text-xs font-bold uppercase tracking-[.12em] text-muted">Saved drafts</h3><div className="mt-2 space-y-2">{assignments.filter((assignment) => assignment.status === "draft").map((assignment) => <div key={assignment.id} className="flex flex-wrap items-center gap-3"><button type="button" onClick={() => editDraft(assignment)} className="text-left text-sm font-semibold text-brand hover:text-brand-dark">Edit {assignment.title}</button><button type="button" onClick={() => void duplicateAssignment(assignment)} className="text-xs font-semibold text-white/60 hover:text-ink">Duplicate</button><button type="button" onClick={() => void archiveAssignment(assignment)} className="text-xs font-semibold text-white/60 hover:text-ink">Archive</button></div>)}</div></div>}
        {localQuizzes.some((quiz) => quiz.status === "draft") && <div className="mt-4 border-t border-[var(--line)] pt-4"><h3 className="text-xs font-bold uppercase tracking-[.12em] text-muted">Saved drafts</h3><div className="mt-2 space-y-2">{localQuizzes.filter((quiz) => quiz.status === "draft").map((quiz) => <div key={quiz.id} className="flex flex-wrap items-center gap-3"><span className="text-sm font-semibold text-ink">{quiz.title}</span><span className="text-xs text-muted">{quiz.questionCount} questions</span><button type="button" onClick={() => { updateLocalQuiz(quiz.id, { status: "published" }); showMessage(`"${quiz.title}" published.`); }} className="text-xs font-semibold text-brand hover:text-brand-dark">Publish</button><button type="button" onClick={() => { updateLocalQuiz(quiz.id, { status: "archived" }); showMessage(`"${quiz.title}" archived.`); }} className="text-xs font-semibold text-white/60 hover:text-ink">Archive</button></div>)}</div></div>}
        {assignments.some((assignment) => assignment.status === "archived") && <div className="mt-4 border-t border-[var(--line)] pt-4"><h3 className="text-xs font-bold uppercase tracking-[.12em] text-muted">Archived</h3><p className="mt-1 text-[11px] text-muted">Hidden from students. Restore to bring an assignment back as a draft.</p><div className="mt-2 space-y-2">{assignments.filter((assignment) => assignment.status === "archived").map((assignment) => <div key={assignment.id} className="flex flex-wrap items-center gap-3"><span className="text-sm text-white/60">{assignment.title}</span><button type="button" onClick={() => void restoreAssignment(assignment)} className="text-xs font-semibold text-brand hover:text-brand-dark">Restore to drafts</button></div>)}</div></div>}
      </SectionCard>
    </div>
  );
}
