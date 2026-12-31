"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import {
  ONBOARDING_STEPS,
  markOnboardingSeen,
  readOnboardingSeen,
} from "@/features/onboarding/first-visit";

/**
 * First-visit intro: three steps, skippable, shown once per browser.
 * Returning visitors never see it again. Demo use is labelled honestly.
 */
export function FirstVisitOnboarding() {
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisible(!readOnboardingSeen(window.localStorage));
  }, []);

  useEffect(() => {
    if (!visible) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const focusables = () => [...(dialog?.querySelectorAll<HTMLElement>("button, a[href]") ?? [])];
    focusables()[0]?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        markOnboardingSeen(window.localStorage);
        setVisible(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [visible]);

  if (!visible) return null;

  const current = ONBOARDING_STEPS[step];
  const last = step === ONBOARDING_STEPS.length - 1;

  function finish() {
    markOnboardingSeen(window.localStorage);
    setVisible(false);
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="glass-card w-full max-w-md rounded-2xl border border-white/15 bg-[#0b0b0b] p-6 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <p className="text-[11px] font-bold uppercase tracking-[.2em] text-brand">
            New here? Step {step + 1} of {ONBOARDING_STEPS.length}
          </p>
          <button
            type="button"
            onClick={finish}
            aria-label="Skip introduction"
            className="rounded-full border border-white/15 p-1.5 text-white/60 transition hover:border-brand/60 hover:text-white"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
        <h2 id="onboarding-title" className="mt-4 text-2xl font-medium leading-tight">
          {current.title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-white/55">{current.body}</p>
        <p className="mt-3 text-xs leading-5 text-white/40">No account needed to start.</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {last ? (
            <Link
              href={current.href}
              onClick={finish}
              className="cta-shine inline-flex items-center gap-2 bg-brand px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-brand-dark"
            >
              {current.action} <ArrowRight size={15} aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              className="cta-shine inline-flex items-center gap-2 bg-brand px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-brand-dark"
            >
              Next <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={finish}
            className="text-sm font-semibold text-white/55 underline decoration-white/25 underline-offset-4 transition hover:text-white"
          >
            Skip intro
          </button>
        </div>
        <div className="mt-6 flex gap-1.5" aria-hidden="true">
          {ONBOARDING_STEPS.map((item, index) => (
            <span
              key={item.title}
              className={`h-1 flex-1 rounded-full ${index <= step ? "bg-brand" : "bg-white/15"}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
