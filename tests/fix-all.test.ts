import { describe, expect, it } from "vitest";
import { resolveAppRole } from "@/lib/auth/authorization";
import { MAX_PRACTICE_SESSION_SECONDS, practiceSecondsBetween } from "@/features/assessments/local-mastery-store";

describe("trusted role resolution (F60)", () => {
  it("trusts teacher only from server-granted app_metadata", () => {
    expect(resolveAppRole({ app_metadata: { role: "teacher" }, user_metadata: {} })).toBe("teacher");
    expect(resolveAppRole({ app_metadata: {}, user_metadata: { role: "teacher" } })).toBeNull();
    expect(resolveAppRole({ user_metadata: { role: "teacher" } })).toBeNull();
  });

  it("keeps the safe student default from user_metadata for first signups", () => {
    expect(resolveAppRole({ user_metadata: { role: "student" } })).toBe("student");
    expect(resolveAppRole({})).toBeNull();
    expect(resolveAppRole({ app_metadata: { role: "admin" }, user_metadata: { role: "student" } })).toBe("student");
  });

  it("app_metadata wins over a conflicting user_metadata", () => {
    expect(resolveAppRole({ app_metadata: { role: "student" }, user_metadata: { role: "teacher" } })).toBe("student");
  });
});

describe("practice time slices (F43)", () => {
  it("counts real elapsed seconds", () => {
    expect(practiceSecondsBetween(0, 90_000)).toBe(90);
  });

  it("ignores accidental instant submits and caps left-open tabs", () => {
    expect(practiceSecondsBetween(0, 2_000)).toBe(0);
    expect(practiceSecondsBetween(0, 8 * 60 * 60 * 1000)).toBe(MAX_PRACTICE_SESSION_SECONDS);
    expect(practiceSecondsBetween(10_000, 0)).toBe(0);
  });
});
