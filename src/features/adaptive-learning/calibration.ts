/**
 * BKT calibration measurement — read-only.
 *
 * The BKT parameters in `src/config/learning.ts` are illustrative demo
 * values, not calibrated or validated educational parameters. This module
 * does NOT change them. It only measures, once real learner attempts exist,
 * whether the mastery estimates actually predict the next response: attempts
 * are grouped by the mastery estimate held *before* the attempt, and each
 * bucket compares the mean predicted chance of a correct answer with the
 * fraction actually answered correctly.
 *
 * Below the minimum attempt count the report says so honestly instead of
 * pretending a small sample can validate anything.
 */

export interface CalibrationAttempt {
  conceptId: string;
  /** BKT mastery estimate held immediately before this attempt. */
  priorMastery: number;
  answeredCorrectly: boolean;
}

export interface CalibrationBucket {
  /** Inclusive lower bound, exclusive upper bound — e.g. "0.7–0.8". */
  range: string;
  attempts: number;
  /** Mean prior mastery in this bucket: the predicted chance correct. */
  predictedCorrect: number;
  /** Fraction of attempts in this bucket answered correctly. */
  observedCorrect: number;
}

export interface CalibrationReport {
  status: "insufficient-data" | "ready";
  attempts: number;
  minAttempts: number;
  buckets: CalibrationBucket[];
  /** Attempt-weighted mean |predicted − observed| across buckets; null until ready. */
  meanAbsoluteCalibrationError: number | null;
  note: string;
}

/** Attempts needed before a calibration number means anything. */
export const MIN_CALIBRATION_ATTEMPTS = 50;

const BUCKET_COUNT = 10;

function bucketRange(index: number): string {
  const lower = (index / BUCKET_COUNT).toFixed(1);
  const upper = ((index + 1) / BUCKET_COUNT).toFixed(1);
  return `${lower}–${upper}`;
}

export function calibrateBkt(
  attempts: readonly CalibrationAttempt[],
  minAttempts: number = MIN_CALIBRATION_ATTEMPTS,
): CalibrationReport {
  for (const attempt of attempts) {
    if (!Number.isFinite(attempt.priorMastery) || attempt.priorMastery < 0 || attempt.priorMastery > 1) {
      throw new RangeError("priorMastery must be a probability between 0 and 1.");
    }
  }

  const sums = Array.from({ length: BUCKET_COUNT }, () => ({ count: 0, priorSum: 0, correct: 0 }));
  for (const attempt of attempts) {
    const index = Math.min(BUCKET_COUNT - 1, Math.floor(attempt.priorMastery * BUCKET_COUNT));
    const bucket = sums[index];
    bucket.count += 1;
    bucket.priorSum += attempt.priorMastery;
    if (attempt.answeredCorrectly) bucket.correct += 1;
  }

  const buckets: CalibrationBucket[] = sums
    .map((bucket, index) => ({
      range: bucketRange(index),
      attempts: bucket.count,
      predictedCorrect: bucket.count === 0 ? 0 : bucket.priorSum / bucket.count,
      observedCorrect: bucket.count === 0 ? 0 : bucket.correct / bucket.count,
    }))
    .filter((bucket) => bucket.attempts > 0);

  if (attempts.length < minAttempts) {
    return {
      status: "insufficient-data",
      attempts: attempts.length,
      minAttempts,
      buckets,
      meanAbsoluteCalibrationError: null,
      note: `Only ${attempts.length} attempts recorded; at least ${minAttempts} are needed before calibration can be trusted. BKT parameters remain illustrative estimates.`,
    };
  }

  const weightedError = buckets.reduce(
    (sum, bucket) => sum + bucket.attempts * Math.abs(bucket.predictedCorrect - bucket.observedCorrect),
    0,
  );
  const meanAbsoluteCalibrationError = weightedError / attempts.length;
  return {
    status: "ready",
    attempts: attempts.length,
    minAttempts,
    buckets,
    meanAbsoluteCalibrationError,
    note: `Mean absolute calibration error is ${meanAbsoluteCalibrationError.toFixed(3)}: 0 means the mastery estimates predicted the next answer exactly; larger values mean the estimates are over- or under-confident. Use this to tune BKT parameters only once the error is stable across fresh data.`,
  };
}
