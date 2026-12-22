"use client";

import { useEffect, useState } from "react";

/**
 * App-level text size (F55). Scales the root font size so rem-based
 * Tailwind text grows/shrinks together; the choice persists in this
 * browser. Editor font size stays its own separate setting.
 */
export type TextSize = "small" | "normal" | "large";

const STORAGE_KEY = "skillpath:text-size";
const SIZES: { value: TextSize; label: string; aria: string }[] = [
  { value: "small", label: "A−", aria: "Smaller text" },
  { value: "normal", label: "A", aria: "Normal text size" },
  { value: "large", label: "A+", aria: "Larger text" },
];

function isTextSize(value: unknown): value is TextSize {
  return value === "small" || value === "normal" || value === "large";
}

export function TextSizeControl() {
  const [size, setSize] = useState<TextSize>("normal");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (isTextSize(stored)) {
        setSize(stored);
        document.documentElement.dataset.textSize = stored;
      }
    } catch {
      // Preference is best-effort.
    }
  }, []);

  return (
    <div role="group" aria-label="Text size" className="flex items-center gap-1">
      {SIZES.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-label={option.aria}
          aria-pressed={size === option.value}
          onClick={() => {
            setSize(option.value);
            document.documentElement.dataset.textSize = option.value;
            try {
              window.localStorage.setItem(STORAGE_KEY, option.value);
            } catch {
              // Preference is best-effort.
            }
          }}
          className={`rounded-md border px-2 py-1.5 text-[11px] font-bold transition ${size === option.value ? "border-brand/60 text-brand" : "border-white/10 text-white/50 hover:text-white"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
