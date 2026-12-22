/**
 * First-visit onboarding state. Shown once per browser, skippable, and
 * never again after it is finished or skipped. Stored only in
 * localStorage — no account, no tracking, no seeded progress.
 */
export const ONBOARDING_STORAGE_KEY = "skillpath:onboarding-seen";

export interface OnboardingStep {
  title: string;
  body: string;
  href: string;
  action: string;
}

/** The three honest steps a new learner takes, in order. */
export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    title: "What SkillPath is",
    body: "Short coding missions shaped around what you already know. A check-in finds your weak concept first, then practice targets it — with hidden tests and a short viva so progress means understanding, not copying.",
    href: "/learn",
    action: "See the learning path",
  },
  {
    title: "Start with the check-in",
    body: "Twelve quick questions across six concepts. There is no pass or fail — the result is a mastery estimate that decides which mission you should try first.",
    href: "/assessment",
    action: "Take the check-in",
  },
  {
    title: "Try your first mission",
    body: "Write code in Python, JavaScript, or TypeScript, run it in your browser, and submit against hidden tests. Hints reveal one level at a time, and the demo needs no account.",
    href: "/arena",
    action: "Open the arena",
  },
];

/** Pure decision: show onboarding only when it has never been seen. */
export function shouldShowOnboarding(storedValue: string | null): boolean {
  return storedValue === null;
}

export function readOnboardingSeen(storage: Pick<Storage, "getItem">): boolean {
  try {
    return !shouldShowOnboarding(storage.getItem(ONBOARDING_STORAGE_KEY));
  } catch {
    return true;
  }
}

export function markOnboardingSeen(storage: Pick<Storage, "setItem">): void {
  try {
    storage.setItem(ONBOARDING_STORAGE_KEY, "1");
  } catch {
    // Private mode or blocked storage: onboarding simply may reappear.
  }
}
