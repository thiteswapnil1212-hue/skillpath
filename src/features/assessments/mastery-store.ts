import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { cookies } from "next/headers";
import type { ConceptMastery } from "@/types/domain";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { isDemoStudentIdentity } from "@/lib/auth/student-session";
import { assertLocalPersistenceAllowed } from "@/lib/persistence";

const LEARNER_COOKIE = "skillpath_learner_id";
const LEARNER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MISSION_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

function hasSupabaseClientConfig(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

function isConceptMasteryArray(value: unknown): value is ConceptMastery[] {
  return Array.isArray(value) && value.every((item) => {
    if (!item || typeof item !== "object") return false;
    const mastery = item as Record<string, unknown>;
    return typeof mastery.conceptId === "string"
      && typeof mastery.probability === "number"
      && Number.isFinite(mastery.probability)
      && mastery.probability >= 0
      && mastery.probability <= 1
      && (mastery.updatedAt === undefined || typeof mastery.updatedAt === "string");
  });
}

export async function getCurrentLearnerId(): Promise<string | null> {
  const cookieStore = await cookies();
  const learnerId = cookieStore.get(LEARNER_COOKIE)?.value;
  return learnerId && LEARNER_ID_PATTERN.test(learnerId) ? learnerId : null;
}

export async function getOrCreateLearnerId(): Promise<string> {
  const cookieStore = await cookies();
  const existingId = cookieStore.get(LEARNER_COOKIE)?.value;
  if (existingId && LEARNER_ID_PATTERN.test(existingId)) return existingId;

  const learnerId = randomUUID();
  cookieStore.set(LEARNER_COOKIE, learnerId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return learnerId;
}

function learnerCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  };
}

/**
 * Points the anonymous learner cookie at an account id. After sign-in every
 * cookie-based path (arena, assessments, code submit) reads and writes the
 * account's mastery, so progress follows the account across browsers.
 */
export async function setLearnerIdCookie(learnerId: string): Promise<void> {
  if (!LEARNER_ID_PATTERN.test(learnerId)) throw new TypeError("Invalid learner id.");
  const cookieStore = await cookies();
  cookieStore.set(LEARNER_COOKIE, learnerId, learnerCookieOptions());
}

/** Drops the learner cookie so the next anonymous visit starts a fresh id. */
export async function clearLearnerIdCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(LEARNER_COOKIE);
}

function masteryFilePath(learnerId: string): string {
  if (!LEARNER_ID_PATTERN.test(learnerId)) throw new TypeError("Invalid learner id.");
  return path.join(process.cwd(), ".data", "learner-mastery", `${learnerId}.json`);
}

function vivaAttemptFilePath(learnerId: string, missionId: string): string {
  if (!LEARNER_ID_PATTERN.test(learnerId) || !MISSION_ID_PATTERN.test(missionId)) {
    throw new TypeError("Invalid learner or mission id.");
  }
  return path.join(process.cwd(), ".data", "learner-mastery", "viva-attempts", `${learnerId}-${missionId}.json`);
}

async function readFileMastery(learnerId: string): Promise<ConceptMastery[] | null> {
  try {
    const content = await readFile(masteryFilePath(learnerId), "utf8");
    const parsed: unknown = JSON.parse(content);
    if (!isConceptMasteryArray(parsed)) throw new Error("Stored learner mastery data is invalid.");
    return parsed;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}

export async function getLearnerMastery(learnerId: string): Promise<ConceptMastery[] | null> {
  const demoIdentity = hasSupabaseClientConfig() && await isDemoStudentIdentity(learnerId);
  const supabase = demoIdentity ? null : await createSupabaseServerClient(learnerId);
  if (!supabase) {
    assertLocalPersistenceAllowed("Learner mastery", true);
    return readFileMastery(learnerId);
  }

  const { data, error } = await supabase
    .from("learner_mastery")
    .select("mastery")
    .eq("learner_id", learnerId)
    .maybeSingle();
  if (error) throw new Error(`Could not read learner mastery: ${error.message}`);
  if (!data) return null;
  if (!isConceptMasteryArray(data.mastery)) throw new Error("Stored learner mastery data is invalid.");
  return data.mastery;
}

export async function saveLearnerMastery(learnerId: string, mastery: readonly ConceptMastery[]): Promise<void> {
  if (!isConceptMasteryArray(mastery)) throw new TypeError("Invalid learner mastery data.");
  const demoIdentity = hasSupabaseClientConfig() && await isDemoStudentIdentity(learnerId);
  const supabase = demoIdentity ? null : await createSupabaseServerClient(learnerId);
  if (supabase) {
    const { error } = await supabase
      .from("learner_mastery")
      .upsert({ learner_id: learnerId, mastery, updated_at: new Date().toISOString() }, { onConflict: "learner_id" });
    if (error) throw new Error(`Could not save learner mastery: ${error.message}`);

    // Mastery timeline: one snapshot row per concept per save, so progress
    // over time (and streaks) can be read back later. Only for signed-in
    // accounts — anonymous rows have no snapshot policy — and only when the
    // snapshots table exists (Phase 2 migration). A missing table must never
    // fail the mastery save itself.
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user.id === learnerId) {
        const { error: snapshotError } = await supabase.from("mastery_snapshots").insert(
          mastery.map((item) => ({ learner_id: learnerId, concept_id: item.conceptId, probability: item.probability })),
        );
        if (snapshotError) console.error("Mastery snapshot could not be saved.", snapshotError);
      }
    } catch (snapshotError) {
      console.error("Mastery snapshot could not be saved.", snapshotError);
    }
    return;
  }

  assertLocalPersistenceAllowed("Learner mastery", true);
  const filePath = masteryFilePath(learnerId);
  const directory = path.dirname(filePath);
  await mkdir(directory, { recursive: true });
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(mastery, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  await rename(temporaryPath, filePath);
}

async function copyVivaAttempts(fromLearnerId: string, toLearnerId: string): Promise<void> {
  const demoIdentity = hasSupabaseClientConfig() && await isDemoStudentIdentity(fromLearnerId);
  const admin = createSupabaseAdminClient();
  if (admin && hasSupabaseClientConfig()) {
    const { data, error } = await admin.from("learner_viva_attempts").select("mission_id").eq("learner_id", fromLearnerId);
    if (error) throw new Error(`Could not read viva attempts: ${error.message}`);
    const missions = (data ?? []).map((row) => String(row.mission_id)).filter((missionId) => MISSION_ID_PATTERN.test(missionId));
    if (missions.length === 0) return;
    const { error: copyError } = await admin.from("learner_viva_attempts").upsert(
      missions.map((missionId) => ({ learner_id: toLearnerId, mission_id: missionId })),
      { onConflict: "learner_id,mission_id", ignoreDuplicates: true },
    );
    if (copyError) throw new Error(`Could not copy viva attempts: ${copyError.message}`);
    return;
  }

  if (demoIdentity || !admin) {
    // Local development fallback: copy the per-mission claim files.
    const directory = path.join(process.cwd(), ".data", "learner-mastery", "viva-attempts");
    let names: string[];
    try {
      names = await readdir(directory);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return;
      throw error;
    }
    for (const name of names) {
      if (!name.startsWith(`${fromLearnerId}-`) || !name.endsWith(".json")) continue;
      const missionId = name.slice(fromLearnerId.length + 1, -".json".length);
      if (!MISSION_ID_PATTERN.test(missionId)) continue;
      const content = await readFile(path.join(directory, name), "utf8");
      const parsed: unknown = JSON.parse(content);
      const record = { ...(parsed as Record<string, unknown>), learnerId: toLearnerId };
      const targetPath = vivaAttemptFilePath(toLearnerId, missionId);
      try {
        await writeFile(targetPath, `${JSON.stringify(record)}\n`, { encoding: "utf8", flag: "wx" });
      } catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === "EEXIST") continue;
        throw error;
      }
    }
  }
}

/**
 * Moves anonymous (cookie) progress onto a signed-in account the first time
 * that account signs in. Per concept the higher probability wins, so nothing
 * the learner already earned is lost. Returns false when there was nothing
 * to move. Never throws: a failed migration must not block sign-in, and the
 * anonymous row is left untouched so a retry stays possible.
 * Demo-learner progress is browser-local sample data and is never migrated.
 */
export async function migrateAnonymousMastery(fromLearnerId: string, toLearnerId: string): Promise<boolean> {
  if (fromLearnerId === toLearnerId) return false;
  if (!LEARNER_ID_PATTERN.test(fromLearnerId) || !LEARNER_ID_PATTERN.test(toLearnerId)) return false;
  // Demo progress is browser-local sample data and is never migrated.
  if (hasSupabaseClientConfig() && await isDemoStudentIdentity(fromLearnerId)) return false;
  try {
    const admin = createSupabaseAdminClient();
    let source: ConceptMastery[] | null;
    let target: ConceptMastery[];
    if (admin && hasSupabaseClientConfig()) {
      // The service-role client reads both rows: the anonymous row is not
      // readable with the signed-in user's JWT (RLS ties rows to auth.uid()).
      const { data: sourceRow, error: sourceError } = await admin
        .from("learner_mastery").select("mastery").eq("learner_id", fromLearnerId).maybeSingle();
      if (sourceError) throw new Error(`Could not read anonymous mastery: ${sourceError.message}`);
      if (!sourceRow || !isConceptMasteryArray(sourceRow.mastery)) return false;
      source = sourceRow.mastery;
      const { data: targetRow, error: targetError } = await admin
        .from("learner_mastery").select("mastery").eq("learner_id", toLearnerId).maybeSingle();
      if (targetError) throw new Error(`Could not read account mastery: ${targetError.message}`);
      target = targetRow && isConceptMasteryArray(targetRow.mastery) ? targetRow.mastery : [];
      const mergedByConcept = new Map<string, ConceptMastery>();
      for (const item of [...target, ...source]) {
        const existing = mergedByConcept.get(item.conceptId);
        if (!existing || item.probability > existing.probability) mergedByConcept.set(item.conceptId, item);
        else if (item.probability === existing.probability && (item.updatedAt ?? "") > (existing.updatedAt ?? "")) mergedByConcept.set(item.conceptId, item);
      }
      const { error: saveError } = await admin.from("learner_mastery").upsert(
        { learner_id: toLearnerId, mastery: [...mergedByConcept.values()], updated_at: new Date().toISOString() },
        { onConflict: "learner_id" },
      );
      if (saveError) throw new Error(`Could not save migrated mastery: ${saveError.message}`);
    } else {
      source = await getLearnerMastery(fromLearnerId);
      if (!source || source.length === 0) return false;
      target = await getLearnerMastery(toLearnerId) ?? [];
      const mergedByConcept = new Map<string, ConceptMastery>();
      for (const item of [...target, ...source]) {
        const existing = mergedByConcept.get(item.conceptId);
        if (!existing || item.probability > existing.probability) mergedByConcept.set(item.conceptId, item);
        else if (item.probability === existing.probability && (item.updatedAt ?? "") > (existing.updatedAt ?? "")) mergedByConcept.set(item.conceptId, item);
      }
      await saveLearnerMastery(toLearnerId, [...mergedByConcept.values()]);
    }

    try {
      await copyVivaAttempts(fromLearnerId, toLearnerId);
    } catch (error) {
      console.error("Anonymous viva attempts could not be migrated.", error);
    }
    return true;
  } catch (error) {
    console.error("Anonymous mastery could not be migrated.", error);
    return false;
  }
}

export async function claimVivaAttemptOnce(learnerId: string, missionId: string): Promise<boolean> {
  if (!LEARNER_ID_PATTERN.test(learnerId) || !MISSION_ID_PATTERN.test(missionId)) {
    throw new TypeError("Invalid learner or mission id.");
  }
  const demoIdentity = hasSupabaseClientConfig() && await isDemoStudentIdentity(learnerId);
  const supabase = demoIdentity ? null : await createSupabaseServerClient(learnerId);
  if (supabase) {
    const { data, error } = await supabase
      .from("learner_viva_attempts")
      .upsert({ learner_id: learnerId, mission_id: missionId }, {
        onConflict: "learner_id,mission_id",
        ignoreDuplicates: true,
      })
      .select("mission_id")
      .maybeSingle();
    if (error) throw new Error(`Could not record viva attempt: ${error.message}`);
    return data !== null;
  }

  assertLocalPersistenceAllowed("Viva attempt records", true);
  const filePath = vivaAttemptFilePath(learnerId, missionId);
  await mkdir(path.dirname(filePath), { recursive: true });
  try {
    await writeFile(filePath, `${JSON.stringify({ learnerId, missionId, countedAt: new Date().toISOString() })}\n`, {
      encoding: "utf8",
      flag: "wx",
    });
    return true;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "EEXIST") return false;
    throw error;
  }
}

export async function releaseVivaAttemptClaim(learnerId: string, missionId: string): Promise<void> {
  const demoIdentity = hasSupabaseClientConfig() && await isDemoStudentIdentity(learnerId);
  const supabase = demoIdentity ? null : await createSupabaseServerClient(learnerId);
  if (supabase) {
    const { error } = await supabase
      .from("learner_viva_attempts")
      .delete()
      .eq("learner_id", learnerId)
      .eq("mission_id", missionId);
    if (error) throw new Error(`Could not release viva attempt: ${error.message}`);
    return;
  }

  assertLocalPersistenceAllowed("Viva attempt records", true);
  try {
    await unlink(vivaAttemptFilePath(learnerId, missionId));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return;
    throw error;
  }
}
