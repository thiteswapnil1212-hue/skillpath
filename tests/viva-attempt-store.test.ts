import { afterEach, describe, expect, it, vi } from "vitest";
import { claimVivaAttemptOnce, releaseVivaAttemptClaim } from "@/features/assessments/mastery-store";

describe("viva attempt persistence", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("atomically grants only one local mastery claim per learner and mission", async () => {
    // Test runs use the in-memory store: never a real database or .data.
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("NEON_AUTH_BASE_URL", "");
    vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "");
    const learnerId = crypto.randomUUID();
    const missionId = `test-${crypto.randomUUID()}`;

    try {
      await expect(claimVivaAttemptOnce(learnerId, missionId)).resolves.toBe(true);
      await expect(claimVivaAttemptOnce(learnerId, missionId)).resolves.toBe(false);
    } finally {
      await releaseVivaAttemptClaim(learnerId, missionId);
    }
  });
});
