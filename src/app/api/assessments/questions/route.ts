import { getPracticeQuestions, getPublicQuestions } from "@/features/assessments/question-bank";
import { checkRateLimit, rateLimitKey, rateLimitResponse } from "@/lib/rate-limit";
import { apiFailure, apiSuccess } from "@/types/api";

/** Deterministic RNG for seeded draws (daily challenge). */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Public check-in/practice questions. Answer keys and explanations never
 * leave the server; grading happens in POST /api/assessments/submit.
 * Query: ?concepts=a,b&count=12 for a practice draw, ?seed=n for a
 * deterministic draw, no params for the standard 12-question check-in.
 */
export function GET(request: Request): Response {
  const limit = checkRateLimit(rateLimitKey(request, "assessment-questions"), 60, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const params = new URL(request.url).searchParams;
  const seedParam = params.get("seed");
  const seed = seedParam === null ? null : Number(seedParam);
  if (seed !== null && !Number.isInteger(seed)) {
    return Response.json(apiFailure("INVALID_SEED", "Seed must be an integer."), { status: 400 });
  }
  const random = seed === null ? Math.random : seededRandom(seed);

  const conceptsParam = params.get("concepts");
  if (conceptsParam === null) {
    return Response.json(apiSuccess(getPublicQuestions(random)));
  }
  const conceptIds = conceptsParam.split(",").map((value) => value.trim()).filter(Boolean);
  const count = Number(params.get("count") ?? "12");
  if (conceptIds.length === 0 || conceptIds.length > 12
    || conceptIds.some((conceptId) => conceptId.length > 60)
    || !Number.isInteger(count) || count < 1 || count > 30) {
    return Response.json(apiFailure("INVALID_QUESTIONS_REQUEST", "Choose concepts and a question count between 1 and 30."), { status: 400 });
  }
  return Response.json(apiSuccess(getPracticeQuestions(conceptIds, count, random)));
}
