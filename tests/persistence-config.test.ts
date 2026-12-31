import { afterEach, describe, expect, it, vi } from "vitest";
import { getLearnerMastery } from "@/features/assessments/mastery-store";
import { assertLocalPersistenceAllowed, PersistenceConfigurationError } from "@/lib/persistence";

afterEach(() => vi.unstubAllEnvs());

describe("production persistence guard", () => {
  it("allows the intentional student demo fallback only with the explicit demo flag", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("NEON_AUTH_BASE_URL", "");
    vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "");
    vi.stubEnv("STUDENT_DEMO_MODE", "true");

    await expect(getLearnerMastery(crypto.randomUUID())).resolves.toBeNull();
  });

  it("refuses non-durable local writes in production without Neon or an explicit demo flag", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("NEON_AUTH_BASE_URL", "");
    vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "");
    vi.stubEnv("STUDENT_DEMO_MODE", "");
    vi.stubEnv("TEACHER_DEMO_MODE", "");

    await expect(getLearnerMastery(crypto.randomUUID())).rejects.toThrowError(PersistenceConfigurationError);
  });

  it("treats partial Neon configuration as unconfigured demo", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "postgresql://example.invalid/skillpath");
    vi.stubEnv("NEON_AUTH_BASE_URL", "");
    vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "");
    vi.stubEnv("STUDENT_DEMO_MODE", "true");

    await expect(getLearnerMastery(crypto.randomUUID())).resolves.toBeNull();
  });

  it("rejects local persistence when Neon is configured but unavailable to the request", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "postgresql://example.invalid/skillpath");
    vi.stubEnv("NEON_AUTH_BASE_URL", "https://example.invalid/auth");
    vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "test-cookie-secret-test-cookie-secret");
    vi.stubEnv("STUDENT_DEMO_MODE", "false");
    vi.stubEnv("TEACHER_DEMO_MODE", "false");

    expect(() => assertLocalPersistenceAllowed("Learner mastery")).toThrowError(PersistenceConfigurationError);
  });
});
