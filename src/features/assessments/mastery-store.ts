import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { cookies } from "next/headers";
import type { ConceptMastery } from "@/types/domain";
import { dbQuery, isNeonConfigured } from "@/lib/neon/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { isDemoStudentIdentity } from "@/lib/auth/student-session";
import { assertLocalPersistenceAllowed } from "@/lib/persistence";

const LEARNER_COOKIE = "skillpath_learner_id";
// Anonymous/demo learner ids are UUIDs; signed-in ids are Neon Auth user
// ids (opaque strings). Both must fit, and the pattern stays filename-safe
// for the local demo store (no slashes or dots).
const LEARNER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const MISSION_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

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
  // Client-readable identity id (not a credential) so browser-local
  // progress scopes to this account; see resolveLocalLearnerId.
  cookieStore.set("skillpath_identity", learnerId, { ...learnerCookieOptions(), httpOnly: false });
  // Signing in ends any active demo in this browser.
  cookieStore.delete("skillpath_demo_active");
}

/** Drops the learner cookie so the next anonymous visit starts a fresh id. */
export async function clearLearnerIdCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(LEARNER_COOKIE);
  cookieStore.delete("skillpath_identity");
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
  const demoIdentity = isNeonConfigured() && await isDemoStudentIdentity(learnerId);
  if (demoIdentity || !isNeonConfigured()) {
    assertLocalPersistenceAllowed("Learner mastery", true);
    return readFileMastery(learnerId);
  }

  const rows = await dbQuery<{ mastery: unknown }>(
    "select mastery from public.learner_mastery where learner_id = $1",
    [learnerId],
  );
  const row = rows?.[0];
  if (!row) return null;
  if (!isConceptMasteryArray(row.mastery)) throw new Error("Stored learner mastery data is invalid.");
  return row.mastery;
}

export async function saveLearnerMastery(learnerId: string, mastery: readonly ConceptMastery[]): Promise<void> {
  if (!isConceptMasteryArray(mastery)) throw new TypeError("Invalid learner mastery data.");
  const demoIdentity = isNeonConfigured() && await isDemoStudentIdentity(learnerId);
  if (!demoIdentity && isNeonConfigured()) {
    await dbQuery(
      `insert into public.learner_mastery (learner_id, mastery, updated_at)
       values ($1, $2::jsonb, now())
       on conflict (learner_id) do update
         set mastery = excluded.mastery, updated_at = excluded.updated_at`,
      [learnerId, JSON.stringify(mastery)],
    );

    // Mastery timeline: one snapshot row per concept per save, so progress
    // over time (and streaks) can be read back later. Only for signed-in
    // accounts — anonymous rows have no snapshot policy — and only when the
    // snapshots table exists (Phase 2 migration). A missing table must never
    // fail the mastery save itself.
    try {
      const user = await getAuthenticatedUser();
      if (user?.id === learnerId && mastery.length > 0) {
        const values = mastery.map((_, index) => `($1, $${index * 2 + 2}, $${index * 2 + 3})`).join(", ");
        const params: unknown[] = [learnerId];
        for (const item of mastery) params.push(item.conceptId, item.probability);
        await dbQuery(
          `insert into public.mastery_snapshots (learner_id, concept_id, probability) values ${values}`,
          params,
        );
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
  const demoIdentity = isNeonConfigured() && await isDemoStudentIdentity(fromLearnerId);
  if (!demoIdentity && isNeonConfigured()) {
    const rows = await dbQuery<{ mission_id: unknown }>(
      "select mission_id from public.learner_viva_attempts where learner_id = $1",
      [fromLearnerId],
    );
    const missions = (rows ?? []).map((row) => String(row.mission_id)).filter((missionId) => MISSION_ID_PATTERN.test(missionId));
    if (missions.length === 0) return;
    const values = missions.map((_, index) => `($1, $${index + 2})`).join(", ");
    await dbQuery(
      `insert into public.learner_viva_attempts (learner_id, mission_id) values ${values}
       on conflict (learner_id, mission_id) do nothing`,
      [toLearnerId, ...missions],
    );
    return;
  }

  if (demoIdentity || !isNeonConfigured()) {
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
  if (isNeonConfigured() && await isDemoStudentIdentity(fromLearnerId)) return false;
  try {
    let source: ConceptMastery[] | null;
    let target: ConceptMastery[];
    if (isNeonConfigured()) {
      // Server-side SQL reads both rows: the anonymous cookie id and the
      // account id are both bound parameters, scoped to exactly those rows.
      const sourceRows = await dbQuery<{ mastery: unknown }>(
        "select mastery from public.learner_mastery where learner_id = $1",
        [fromLearnerId],
      );
      const sourceRow = sourceRows?.[0];
      if (!sourceRow || !isConceptMasteryArray(sourceRow.mastery)) return false;
      source = sourceRow.mastery;
      const targetRows = await dbQuery<{ mastery: unknown }>(
        "select mastery from public.learner_mastery where learner_id = $1",
        [toLearnerId],
      );
      const targetRow = targetRows?.[0];
      target = targetRow && isConceptMasteryArray(targetRow.mastery) ? targetRow.mastery : [];
      const mergedByConcept = new Map<string, ConceptMastery>();
      for (const item of [...target, ...source]) {
        const existing = mergedByConcept.get(item.conceptId);
        if (!existing || item.probability > existing.probability) mergedByConcept.set(item.conceptId, item);
        else if (item.probability === existing.probability && (item.updatedAt ?? "") > (existing.updatedAt ?? "")) mergedByConcept.set(item.conceptId, item);
      }
      await dbQuery(
        `insert into public.learner_mastery (learner_id, mastery, updated_at)
         values ($1, $2::jsonb, now())
         on conflict (learner_id) do update
           set mastery = excluded.mastery, updated_at = excluded.updated_at`,
        [toLearnerId, JSON.stringify([...mergedByConcept.values()])],
      );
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
  const demoIdentity = isNeonConfigured() && await isDemoStudentIdentity(learnerId);
  if (!demoIdentity && isNeonConfigured()) {
    const rows = await dbQuery<{ mission_id: unknown }>(
      `insert into public.learner_viva_attempts (learner_id, mission_id)
       values ($1, $2)
       on conflict (learner_id, mission_id) do nothing
       returning mission_id`,
      [learnerId, missionId],
    );
    return (rows?.length ?? 0) > 0;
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
  const demoIdentity = isNeonConfigured() && await isDemoStudentIdentity(learnerId);
  if (!demoIdentity && isNeonConfigured()) {
    await dbQuery(
      "delete from public.learner_viva_attempts where learner_id = $1 and mission_id = $2",
      [learnerId, missionId],
    );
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
