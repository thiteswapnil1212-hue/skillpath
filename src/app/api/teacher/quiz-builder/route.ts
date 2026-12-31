import { randomUUID } from "node:crypto";
import { z } from "zod";
import { apiFailure, apiSuccess } from "@/types/api";
import { buildBankQuizAssignmentQuestions, getBankQuizQuestions } from "@/features/assessments/question-bank";
import { OwnershipError, saveAssignment } from "@/features/teacher-portal/server-store";
import type { TeacherQuizSet } from "@/features/teacher-portal/contracts";
import { getTeacherSession } from "@/lib/auth/teacher-session";
import { persistenceErrorDetails } from "@/lib/persistence";

// Teacher quiz builder over the built-in question bank. Preview returns
// public questions only (no answer keys). Saving builds the assignment
// questions server-side from the chosen ids, so keys never reach a
// browser; students only ever receive the published quiz through the
// existing student routes, which strip answers.

const conceptIdsSchema = z.array(z.string().min(1).max(60)).min(1).max(12);
const difficultiesSchema = z.array(z.enum(["starter", "developing", "stretch"])).min(1).max(3);

const previewSchema = z.object({
  conceptIds: conceptIdsSchema,
  difficulties: difficultiesSchema,
  count: z.number().int().min(1).max(20),
}).strict();

const saveSchema = z.object({
  title: z.string().min(1).max(200),
  subject: z.string().min(1).max(120),
  topic: z.string().min(1).max(120),
  learningStage: z.enum(["diagnostic", "practice"]).default("diagnostic"),
  status: z.enum(["draft", "published"]).default("draft"),
  questionIds: z.array(z.string().min(1).max(80)).min(1).max(20),
  classIds: z.array(z.string().uuid()).max(50).optional(),
  dueAt: z.string().datetime().optional(),
}).strict();

async function teacherId(): Promise<string> {
  const session = await getTeacherSession();
  if (!session) throw new Error("UNAUTHENTICATED");
  return session.id;
}

function authFailure(error: unknown, fallbackCode: string, fallbackMessage: string): Response {
  if (error instanceof Error && error.message === "UNAUTHENTICATED") {
    return Response.json(apiFailure("TEACHER_AUTH_REQUIRED", "Teacher access is required."), { status: 401 });
  }
  if (error instanceof OwnershipError) {
    return Response.json(apiFailure(error.code, error.message), { status: 403 });
  }
  const failure = persistenceErrorDetails(error, fallbackCode, fallbackMessage);
  return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
}

export async function GET(request: Request): Promise<Response> {
  try {
    await teacherId();
    const params = new URL(request.url).searchParams;
    const parsed = previewSchema.safeParse({
      conceptIds: (params.get("concepts") ?? "").split(",").filter(Boolean),
      difficulties: (params.get("difficulties") ?? "").split(",").filter(Boolean),
      count: Number(params.get("count") ?? "5"),
    });
    if (!parsed.success) {
      return Response.json(apiFailure("INVALID_QUIZ_PREVIEW", "Choose at least one concept and difficulty, and 1 to 20 questions."), { status: 400 });
    }
    const questions = getBankQuizQuestions(parsed.data.conceptIds, parsed.data.difficulties, parsed.data.count);
    return Response.json(apiSuccess({ questions }));
  } catch (error) {
    return authFailure(error, "QUIZ_PREVIEW_FAILED", "Quiz preview could not be loaded.");
  }
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try { body = await request.json(); } catch {
    return Response.json(apiFailure("INVALID_JSON", "Request body must be valid JSON."), { status: 400 });
  }
  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(apiFailure("INVALID_QUIZ", "Add a title, subject, topic, and at least one bank question."), { status: 400 });
  }
  const questions = buildBankQuizAssignmentQuestions(parsed.data.questionIds, parsed.data.subject, parsed.data.topic);
  if (questions.length !== new Set(parsed.data.questionIds).size) {
    return Response.json(apiFailure("UNKNOWN_QUESTIONS", "Some chosen questions are not in the bank. Preview again and retry."), { status: 400 });
  }
  if (parsed.data.status === "published") {
    const countValid = parsed.data.learningStage === "diagnostic"
      ? questions.length >= 4 && questions.length <= 5
      : questions.length >= 6 && questions.length <= 7;
    if (!countValid) {
      return Response.json(apiFailure("INVALID_QUIZ", parsed.data.learningStage === "diagnostic"
        ? "Published diagnostics require 4 to 5 questions. Save as a draft or adjust the count."
        : "Published follow-up sets require 6 to 7 questions. Save as a draft or adjust the count."), { status: 400 });
    }
  }
  try {
    const ownerId = await teacherId();
    const now = new Date().toISOString();
    const assignment: TeacherQuizSet = {
      id: randomUUID(),
      topicId: randomUUID(),
      ownerId,
      title: parsed.data.title,
      subject: parsed.data.subject,
      topic: parsed.data.topic,
      instructions: "Built from the SkillPath question bank by your teacher.",
      status: parsed.data.status,
      learningStage: parsed.data.learningStage,
      createdAt: now,
      publishedAt: parsed.data.status === "published" ? now : undefined,
      dueAt: parsed.data.dueAt,
      classIds: parsed.data.classIds ?? [],
      visualExplanation: null,
      questions: questions.map((question) => ({
        ...question,
        reviewStatus: parsed.data.status === "published" ? "published" as const : "reviewed" as const,
      })),
    };
    const storage = await saveAssignment(assignment);
    return Response.json(apiSuccess({ id: assignment.id, title: assignment.title, status: assignment.status, questionCount: questions.length, storage, subject: assignment.subject, topic: assignment.topic, dueAt: assignment.dueAt ?? null, questionIds: parsed.data.questionIds }));
  } catch (error) {
    return authFailure(error, "QUIZ_SAVE_FAILED", "Quiz could not be saved.");
  }
}
