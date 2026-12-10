import { describe, expect, it } from "vitest";
import { calibrateBkt, MIN_CALIBRATION_ATTEMPTS, type CalibrationAttempt } from "@/features/adaptive-learning/calibration";

function attempts(priorMastery: number, correct: number, total: number, conceptId = "loops"): CalibrationAttempt[] {
  return Array.from({ length: total }, (_, index) => ({
    conceptId,
    priorMastery,
    answeredCorrectly: index < correct,
  }));
}

describe("BKT calibration harness", () => {
  it("reports insufficient data for an empty attempt list", () => {
    const report = calibrateBkt([]);

    expect(report.status).toBe("insufficient-data");
    expect(report.attempts).toBe(0);
    expect(report.minAttempts).toBe(MIN_CALIBRATION_ATTEMPTS);
    expect(report.meanAbsoluteCalibrationError).toBeNull();
    expect(report.buckets).toEqual([]);
    expect(report.note).toContain("illustrative estimates");
  });

  it("reports insufficient data below the minimum attempt count", () => {
    const report = calibrateBkt(attempts(0.8, 2, 3));

    expect(report.status).toBe("insufficient-data");
    expect(report.meanAbsoluteCalibrationError).toBeNull();
    expect(report.buckets).toHaveLength(1);
    expect(report.buckets[0].range).toBe("0.8–0.9");
  });

  it("reports zero error when predictions match outcomes exactly", () => {
    const report = calibrateBkt(attempts(0.8, 8, 10), 10);

    expect(report.status).toBe("ready");
    expect(report.buckets).toHaveLength(1);
    expect(report.buckets[0].predictedCorrect).toBeCloseTo(0.8);
    expect(report.buckets[0].observedCorrect).toBeCloseTo(0.8);
    expect(report.meanAbsoluteCalibrationError).toBeCloseTo(0);
  });

  it("reports the size of over-confidence", () => {
    const report = calibrateBkt(attempts(0.9, 5, 10), 10);

    expect(report.status).toBe("ready");
    expect(report.meanAbsoluteCalibrationError).toBeCloseTo(0.4);
  });

  it("buckets attempts by prior mastery and weights the error by bucket size", () => {
    const report = calibrateBkt(
      [...attempts(0.8, 8, 10), ...attempts(0.2, 2, 10, "arrays")],
      20,
    );

    expect(report.status).toBe("ready");
    expect(report.buckets.map((bucket) => bucket.range)).toEqual(["0.2–0.3", "0.8–0.9"]);
    expect(report.meanAbsoluteCalibrationError).toBeCloseTo(0);
  });

  it("places a prior mastery of 1 in the top bucket", () => {
    const report = calibrateBkt(attempts(1, 1, 1), 1);

    expect(report.buckets).toHaveLength(1);
    expect(report.buckets[0].range).toBe("0.9–1.0");
  });

  it("rejects a prior mastery that is not a probability", () => {
    expect(() => calibrateBkt([{ conceptId: "loops", priorMastery: 1.2, answeredCorrectly: true }])).toThrow(RangeError);
    expect(() => calibrateBkt([{ conceptId: "loops", priorMastery: Number.NaN, answeredCorrectly: false }])).toThrow(RangeError);
  });
});
