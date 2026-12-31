import { describe, expect, it } from "vitest";
import { parseAppRole } from "@/lib/auth/session";
import { generateInviteCode, isInviteCode } from "@/features/classes/classes";
import { calculateStreakDays } from "@/features/teacher-analytics/summary";

describe("parseAppRole", () => {
  it("accepts the student and teacher roles", () => {
    expect(parseAppRole("student")).toBe("student");
    expect(parseAppRole("teacher")).toBe("teacher");
  });

  it("rejects anything that is not a role", () => {
    expect(parseAppRole("admin")).toBeNull();
    expect(parseAppRole("Student")).toBeNull();
    expect(parseAppRole("")).toBeNull();
    expect(parseAppRole(null)).toBeNull();
    expect(parseAppRole(undefined)).toBeNull();
    expect(parseAppRole(42)).toBeNull();
  });
});

describe("invite codes", () => {
  it("accepts codes in the XXXX-XXXX readable format", () => {
    expect(isInviteCode("K7Q2-M9XD")).toBe(true);
    expect(isInviteCode("AAAA-9999")).toBe(true);
  });

  it("rejects lowercase, missing dashes, short codes, and ambiguous characters", () => {
    expect(isInviteCode("k7q2-m9xd")).toBe(false);
    expect(isInviteCode("K7Q2M9XD")).toBe(false);
    expect(isInviteCode("K7Q2-M9X")).toBe(false);
    expect(isInviteCode("O7Q2-M9XD")).toBe(false);
    expect(isInviteCode("17Q2-M9XD")).toBe(false);
    expect(isInviteCode("K7Q2-M9X1")).toBe(false);
    expect(isInviteCode("")).toBe(false);
  });

  it("generates codes that pass validation, deterministically with a fixed random source", () => {
    expect(generateInviteCode(() => 0)).toBe("AAAA-AAAA-AAAA");
    expect(generateInviteCode(() => 0.999)).toBe("9999-9999-9999");
    expect(isInviteCode("K7Q2-M9XD-4F8H")).toBe(true);
    expect(isInviteCode(generateInviteCode())).toBe(true);
  });
});

describe("calculateStreakDays", () => {
  it("returns 0 with no active days", () => {
    expect(calculateStreakDays([], new Date("2026-12-09T12:00:00.000Z"))).toBe(0);
  });

  it("counts consecutive days ending on the as-of day", () => {
    expect(calculateStreakDays(["2026-12-09", "2026-12-08", "2026-12-07"], new Date("2026-12-09T12:00:00.000Z"))).toBe(3);
  });

  it("keeps the streak the morning after the last active day", () => {
    expect(calculateStreakDays(["2026-12-09", "2026-12-08"], new Date("2026-12-10T08:00:00.000Z"))).toBe(2);
  });

  it("stops at the first gap", () => {
    expect(calculateStreakDays(["2026-12-09", "2026-12-07"], new Date("2026-12-09T12:00:00.000Z"))).toBe(1);
  });

  it("ignores malformed dates and future-only activity", () => {
    expect(calculateStreakDays(["2026-12-09", "not-a-date", "2026-12-08"], new Date("2026-12-09T12:00:00.000Z"))).toBe(2);
    expect(calculateStreakDays(["2026-12-09"], new Date("2026-12-08T12:00:00.000Z"))).toBe(0);
  });
});
