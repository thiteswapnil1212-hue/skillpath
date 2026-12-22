import { describe, expect, it } from "vitest";
import {
  dueReviews,
  isReviewRecord,
  REVIEW_INTERVAL_DAYS,
  scheduleReview,
} from "@/features/assessments/spaced-repetition";

const day = (offset: number) => new Date(Date.UTC(2026, 11, 22 + offset, 10, 0, 0));

describe("scheduleReview", () => {
  it("schedules the first review +1 day after a real pass", () => {
    const records = scheduleReview([], "loops", true, day(0));
    expect(records).toHaveLength(1);
    expect(records[0].conceptId).toBe("loops");
    expect(records[0].stage).toBe(0);
    expect(records[0].dueAt).toBe(day(1).toISOString());
  });

  it("seeds nothing on a fail with no prior pass", () => {
    expect(scheduleReview([], "loops", false, day(0))).toEqual([]);
  });

  it("advances +1 -> +3 -> +7 -> +14 when due reviews pass", () => {
    let records = scheduleReview([], "loops", true, day(0));
    records = scheduleReview(records, "loops", true, day(1));
    expect(records[0].stage).toBe(1);
    expect(records[0].dueAt).toBe(day(1 + 3).toISOString());
    records = scheduleReview(records, "loops", true, day(4));
    expect(records[0].stage).toBe(2);
    expect(records[0].dueAt).toBe(day(4 + 7).toISOString());
    records = scheduleReview(records, "loops", true, day(11));
    expect(records[0].stage).toBe(3);
    expect(records[0].dueAt).toBe(day(11 + 14).toISOString());
    // Stage caps at the last interval.
    records = scheduleReview(records, "loops", true, day(25));
    expect(records[0].stage).toBe(REVIEW_INTERVAL_DAYS.length - 1);
  });

  it("resets to +1 day when a due review fails", () => {
    let records = scheduleReview([], "arrays", true, day(0));
    records = scheduleReview(records, "arrays", true, day(1));
    records = scheduleReview(records, "arrays", false, day(4));
    expect(records[0].stage).toBe(0);
    expect(records[0].dueAt).toBe(day(5).toISOString());
  });

  it("extra practice before the due date does not move the schedule", () => {
    const records = scheduleReview([], "loops", true, day(0));
    const again = scheduleReview(records, "loops", true, day(0));
    expect(again[0].dueAt).toBe(day(1).toISOString());
    const failedEarly = scheduleReview(records, "loops", false, day(0));
    expect(failedEarly[0].dueAt).toBe(day(1).toISOString());
  });

  it("keeps concepts independent", () => {
    let records = scheduleReview([], "loops", true, day(0));
    records = scheduleReview(records, "arrays", true, day(0));
    expect(records.map((record) => record.conceptId).sort()).toEqual(["arrays", "loops"]);
  });
});

describe("dueReviews", () => {
  it("shows nothing due for a fresh browser or before the due date", () => {
    expect(dueReviews([], day(0))).toEqual([]);
    const records = scheduleReview([], "loops", true, day(0));
    expect(dueReviews(records, day(0))).toEqual([]);
  });

  it("shows reviews once due, oldest first", () => {
    let records = scheduleReview([], "loops", true, day(0));
    records = scheduleReview(records, "arrays", true, day(1));
    const due = dueReviews(records, day(3));
    expect(due.map((record) => record.conceptId)).toEqual(["loops", "arrays"]);
  });
});

describe("isReviewRecord", () => {
  it("validates stored records", () => {
    expect(isReviewRecord({ conceptId: "loops", stage: 0, dueAt: day(1).toISOString(), updatedAt: day(0).toISOString() })).toBe(true);
    expect(isReviewRecord({ conceptId: "loops", stage: -1, dueAt: "x", updatedAt: "y" })).toBe(false);
    expect(isReviewRecord(null)).toBe(false);
  });
});
