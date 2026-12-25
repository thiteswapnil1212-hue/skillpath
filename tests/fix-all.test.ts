import { describe, expect, it } from "vitest";
import { parseAppRole, resolveProfileRole } from "@/lib/auth/authorization";
import { MAX_PRACTICE_SESSION_SECONDS, practiceSecondsBetween } from "@/features/assessments/local-mastery-store";

describe("trusted role resolution (F60, Neon profiles)", () => {
  it("trusts teacher only from the granted profile role", () => {
    expect(resolveProfileRole({ role: "teacher", requested_role: "teacher" })).toBe("teacher");
    expect(resolveProfileRole({ role: "student", requested_role: "teacher" })).toBe("student");
    expect(resolveProfileRole({ requested_role: "teacher" })).toBe("student");
  });

  it("keeps the safe student default for first signups", () => {
    expect(resolveProfileRole({ role: "student" })).toBe("student");
    expect(resolveProfileRole({})).toBe("student");
    expect(resolveProfileRole(null)).toBe("student");
    expect(resolveProfileRole({ role: "admin", requested_role: "teacher" })).toBe("student");
  });

  it("parses only real roles", () => {
    expect(parseAppRole("teacher")).toBe("teacher");
    expect(parseAppRole("student")).toBe("student");
    expect(parseAppRole("admin")).toBeNull();
    expect(parseAppRole(undefined)).toBeNull();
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
