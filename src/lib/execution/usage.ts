/**
 * Remote-execution usage records: the cost-visibility trail for every
 * billable provider call.
 *
 * Each remote run appends one JSON line to
 * `.data/execution-usage/<UTC-date>.jsonl` (local development) and one
 * `console.info` line (visible in server logs on serverless hosts, where
 * the local file does not survive). Records never contain source code —
 * only who ran, which provider, which language, the outcome, and how long
 * it took. Teachers read the trail through
 * GET /api/teacher/execution-usage.
 *
 * Recording is best-effort by design: a logging failure must never change
 * an execution response, so recordRemoteExecutionUsage never throws.
 */
import { appendFile, mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";

export interface RemoteExecutionUsageEntry {
  occurredAt: string;
  userId: string;
  provider: string;
  language: string;
  kind: "run" | "submit";
  outcome: string;
  durationMs: number;
}

export interface RemoteExecutionUsageSummary {
  date: string;
  totalRuns: number;
  byProvider: Record<string, number>;
  byOutcome: Record<string, number>;
  byUser: { userId: string; runs: number }[];
  totalDurationMs: number;
}

const USAGE_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isRemoteExecutionUsageDate(value: string): boolean {
  return USAGE_DATE_PATTERN.test(value);
}

export function remoteExecutionUsageDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function usageDirectory(): string {
  return path.join(process.cwd(), ".data", "execution-usage");
}

function usageFilePath(date: string): string {
  if (!isRemoteExecutionUsageDate(date)) throw new TypeError("Invalid usage date.");
  return path.join(usageDirectory(), date + ".jsonl");
}

function isUsageEntry(value: unknown): value is RemoteExecutionUsageEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.occurredAt === "string" &&
    typeof entry.userId === "string" &&
    typeof entry.provider === "string" &&
    typeof entry.language === "string" &&
    (entry.kind === "run" || entry.kind === "submit") &&
    typeof entry.outcome === "string" &&
    typeof entry.durationMs === "number" &&
    Number.isFinite(entry.durationMs)
  );
}

export async function recordRemoteExecutionUsage(entry: RemoteExecutionUsageEntry): Promise<void> {
  console.info(
    "[remote-execution] user=" +
      entry.userId +
      " provider=" +
      entry.provider +
      " language=" +
      entry.language +
      " kind=" +
      entry.kind +
      " outcome=" +
      entry.outcome +
      " durationMs=" +
      entry.durationMs,
  );
  try {
    const date = entry.occurredAt.slice(0, 10);
    const filePath = usageFilePath(date);
    await mkdir(path.dirname(filePath), { recursive: true });
    await appendFile(filePath, JSON.stringify(entry) + "\n", { encoding: "utf8" });
  } catch (error) {
    console.error("Remote execution usage could not be recorded.", error);
  }
}

export async function readRemoteExecutionUsage(date: string): Promise<RemoteExecutionUsageEntry[]> {
  let content: string;
  try {
    content = await readFile(usageFilePath(date), "utf8");
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return [];
    throw error;
  }
  const entries: RemoteExecutionUsageEntry[] = [];
  for (const line of content.split("\n")) {
    if (!line.trim()) continue;
    try {
      const parsed: unknown = JSON.parse(line);
      if (isUsageEntry(parsed)) entries.push(parsed);
    } catch {
      continue;
    }
  }
  return entries;
}

export async function listRemoteExecutionUsageDates(): Promise<string[]> {
  try {
    const names = await readdir(usageDirectory());
    return names
      .filter((name) => name.endsWith(".jsonl") && isRemoteExecutionUsageDate(name.slice(0, 10)))
      .map((name) => name.slice(0, 10))
      .sort()
      .reverse();
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return [];
    throw error;
  }
}

export function summarizeRemoteExecutionUsage(date: string, entries: RemoteExecutionUsageEntry[]): RemoteExecutionUsageSummary {
  const byProvider: Record<string, number> = {};
  const byOutcome: Record<string, number> = {};
  const byUserCounts = new Map<string, number>();
  let totalDurationMs = 0;
  for (const entry of entries) {
    byProvider[entry.provider] = (byProvider[entry.provider] ?? 0) + 1;
    byOutcome[entry.outcome] = (byOutcome[entry.outcome] ?? 0) + 1;
    byUserCounts.set(entry.userId, (byUserCounts.get(entry.userId) ?? 0) + 1);
    totalDurationMs += entry.durationMs;
  }
  const byUser = [...byUserCounts.entries()]
    .map(([userId, runs]) => ({ userId, runs }))
    .sort((left, right) => right.runs - left.runs);
  return { date, totalRuns: entries.length, byProvider, byOutcome, byUser, totalDurationMs };
}
