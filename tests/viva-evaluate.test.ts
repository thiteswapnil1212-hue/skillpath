import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  claimVivaAttemptOnce: vi.fn(),
  getOrCreateLearnerId: vi.fn(),
  getLearnerMastery: vi.fn(),
  releaseVivaAttemptClaim: vi.fn(),
  saveLearnerMastery: vi.fn(),
}));

vi.mock("@/features/assessments/mastery-store", () => ({
  claimVivaAttemptOnce: mocks.claimVivaAttemptOnce,
  getOrCreateLearnerId: mocks.getOrCreateLearnerId,
  getLearnerMastery: mocks.getLearnerMastery,
  releaseVivaAttemptClaim: mocks.releaseVivaAttemptClaim,
  saveLearnerMastery: mocks.saveLearnerMastery,
}));
vi.mock("@/features/code-execution/handler", () => ({
  readBoundedJson: async (request: Request) => ({ ok: true, data: await request.json() }),
}));

import { POST } from "@/app/api/viva/evaluate/route";

const pythonFactorial = `def factorial(n):
    if n < 0:
        return -1
    result = 1
    for i in range(2, n + 1):
        result *= i
    return result`;

const countDown = `function countDown(initial) {
  const counted = [];
  for (let cursor = initial; cursor >= 1; cursor -= 1) {
    counted.push(cursor);
  }
  return counted;
}`;

function post(body: unknown): Promise<Response> {
  return POST(new Request("http://localhost/api/viva/evaluate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
}

beforeEach(() => {
  mocks.getOrCreateLearnerId.mockResolvedValue("learner-1");
  mocks.getLearnerMastery.mockResolvedValue([]);
  mocks.claimVivaAttemptOnce.mockResolvedValue(true);
  mocks.saveLearnerMastery.mockResolvedValue(undefined);
  mocks.releaseVivaAttemptClaim.mockResolvedValue(undefined);
});

afterEach(() => vi.clearAllMocks());

describe("viva evaluate route", () => {
  it("accepts and scores a 2-answer generic viva, claiming the mission once", async () => {
    const response = await post({
      language: "python",
      sourceCode: pythonFactorial,
      missionId: "factorial",
      answers: [
        { questionId: "return-path", answer: "It returns result, the finished factorial value." },
        { questionId: "accumulator-role", answer: "result holds the running product as it builds up." },
      ],
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.data.evaluations).toHaveLength(2);
    expect(payload.data.evaluations.every((evaluation: { evaluatedBy: string }) => evaluation.evaluatedBy === "heuristic")).toBe(true);
    expect(payload.data.masteryCounted).toBe(true);
    expect(mocks.claimVivaAttemptOnce).toHaveBeenCalledWith("learner-1", "factorial");
  });

  it("rejects mismatched answer counts and question ids", async () => {
    const oneAnswer = await post({
      language: "python",
      sourceCode: pythonFactorial,
      missionId: "factorial",
      answers: [{ questionId: "return-path", answer: "It returns result." }],
    });
    const wrongIds = await post({
      language: "python",
      sourceCode: pythonFactorial,
      missionId: "factorial",
      answers: [
        { questionId: "loop-condition", answer: "It loops until done." },
        { questionId: "return-path", answer: "It returns result." },
      ],
    });
    const emptyAnswer = await post({
      language: "python",
      sourceCode: pythonFactorial,
      missionId: "factorial",
      answers: [
        { questionId: "return-path", answer: "   " },
        { questionId: "accumulator-role", answer: "result holds the product." },
      ],
    });

    expect(oneAnswer.status).toBe(400);
    expect(wrongIds.status).toBe(400);
    expect(emptyAnswer.status).toBe(400);
    expect(mocks.claimVivaAttemptOnce).not.toHaveBeenCalled();
  });

  it("keeps 3-answer countDown behaviour and the historical countdown claim key", async () => {
    const response = await post({
      language: "javascript",
      sourceCode: countDown,
      answers: [
        { questionId: "loop-condition", answer: "It checks cursor >= 1 and stops when cursor is below 1." },
        { questionId: "return-path", answer: "It returns the one-item array [1]." },
        { questionId: "accumulator-role", answer: "counted stores each number from initial down to 1." },
      ],
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.data.evaluations.map((evaluation: { score: number }) => evaluation.score)).toEqual([1, 1, 1]);
    expect(mocks.claimVivaAttemptOnce).toHaveBeenCalledWith("learner-1", "countdown");
  });

  it("does not count mastery again when the mission viva was already claimed", async () => {
    mocks.claimVivaAttemptOnce.mockResolvedValue(false);

    const response = await post({
      language: "python",
      sourceCode: pythonFactorial,
      missionId: "factorial",
      answers: [
        { questionId: "return-path", answer: "It returns result, the finished factorial value." },
        { questionId: "accumulator-role", answer: "result holds the running product as it builds up." },
      ],
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.data.masteryCounted).toBe(false);
    expect(payload.data.message).toContain("factorial mission was already counted");
    expect(mocks.saveLearnerMastery).not.toHaveBeenCalled();
  });
});
