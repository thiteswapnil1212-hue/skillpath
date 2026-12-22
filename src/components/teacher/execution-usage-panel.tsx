"use client";

import { useEffect, useState } from "react";
import { SectionCard } from "@/components/ui/section-card";
import type { ApiResponse } from "@/types/api";

type ExecutionUsageData = {
  date: string;
  totalRuns: number;
  byProvider: Record<string, number>;
  byOutcome: Record<string, number>;
  byUser: Array<{ userId: string; runs: number }>;
  totalDurationMs: number;
  entries: Array<{ occurredAt: string; userId: string; provider: string; language: string; kind: string; outcome: string; durationMs: number }>;
  availableDates: string[];
  note?: string;
};

/**
 * Teacher view of the gated remote-execution usage log
 * (GET /api/teacher/execution-usage). Honest empty state: remote execution
 * is off until the server env enables it, and on serverless hosts the
 * local log may be empty even when runs happened (they live in the server
 * logs) — the API note says so and is shown verbatim.
 */
export function ExecutionUsagePanel() {
  const [data, setData] = useState<ExecutionUsageData | null>(null);
  const [date, setDate] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const response = await fetch(date ? `/api/teacher/execution-usage?date=${encodeURIComponent(date)}` : "/api/teacher/execution-usage", { cache: "no-store" });
        const payload = await response.json() as ApiResponse<ExecutionUsageData>;
        if (!response.ok || !payload.ok) throw new Error(payload.ok ? "Execution usage could not be loaded." : payload.error.message);
        if (active) { setData(payload.data); setError(""); }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Execution usage could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [date]);

  return <SectionCard>
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 className="text-lg font-bold text-ink">Remote execution usage</h2>
        <p className="mt-1 text-xs leading-5 text-muted">Signed-in TypeScript runs on the gated remote provider, per UTC day. Python and JavaScript run in the browser and never appear here.</p>
      </div>
      {data && data.availableDates.length > 0 && <label className="text-xs text-muted">Day
        <select aria-label="Usage day" value={date || data.date} onChange={(event) => setDate(event.target.value)} className="ml-2 rounded-lg border border-white/10 bg-[#18262e] px-2 py-2 text-xs font-semibold text-white/80">
          {data.availableDates.map((day) => <option key={day} value={day}>{day}</option>)}
        </select>
      </label>}
    </div>
    {loading ? <p role="status" className="mt-4 text-sm text-muted">Loading usage…</p>
      : error ? <p role="alert" className="mt-4 text-sm text-[#ffb3aa]">{error}</p>
      : !data || data.totalRuns === 0 ? <p className="mt-4 text-sm text-muted">{data?.note ?? "No remote runs are recorded for this date. Remote execution stays off until it is enabled on the server."}</p>
      : <div className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: "Remote runs", value: String(data.totalRuns) },
              { label: "Learners", value: String(data.byUser.length) },
              { label: "Provider time", value: `${(data.totalDurationMs / 1000).toFixed(1)}s` },
            ].map((item) => <div key={item.label} className="rounded-xl border border-white/10 bg-black/20 px-3 py-3"><p className="text-[10px] font-bold uppercase tracking-[.13em] text-muted">{item.label}</p><p className="mt-1 text-xl font-extrabold text-ink">{item.value}</p></div>)}
          </div>
          <p className="text-xs text-muted">By provider: {Object.entries(data.byProvider).map(([name, runs]) => `${name} ${runs}`).join(" · ")} — by outcome: {Object.entries(data.byOutcome).map(([name, runs]) => `${name} ${runs}`).join(" · ")}</p>
          <div className="divide-y divide-[var(--line)]">
            {data.entries.slice(-20).reverse().map((entry, index) => <p key={`${entry.occurredAt}-${index}`} className="flex flex-wrap justify-between gap-3 py-2 text-xs">
              <span className="text-white/75">{new Date(entry.occurredAt).toLocaleString()} · {entry.kind} · {entry.language} · {entry.provider}</span>
              <span className="text-muted">Learner {entry.userId.slice(0, 8)} · {entry.outcome} · {(entry.durationMs / 1000).toFixed(1)}s</span>
            </p>)}
          </div>
        </div>}
  </SectionCard>;
}
