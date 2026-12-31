import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { cookies } from "next/headers";
import type { ConceptMastery } from "@/types/domain";
import { dbQuery, isNeonConfigured } from "@/lib/neon/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { getStudentSession, isDemoStudentIdentity } from "@/lib/auth/student-session";
import { signIdentityCookie, verifyIdentityCookie } from "@/lib/auth/signed-cookie";
import { assertLocalPersistenceAllowed } from "@/lib/persistence";

const LEARNER_COOKIE = "skillpath_learner_id";
// Anonymous and demo learner ids are UUIDs. Signed-in identity comes from
// the Neon Auth session only and is NEVER written into a cookie the app
// trusts (the old unsigned cookie held the account id, so anyone who
// learned a victim id could write that account's mastery). The learner
// cookie holds an HMAC-signed anonymous/demo id; unsigned or tampered
// values are ignored. The pattern stays filename-safe for the local
// demo store (no slashes or dots).
const LEARNER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const ANONYMOUS_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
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

/**
 * The verified anonymous learner id from the signed cookie, or null.
 * This is the only identity sign-in migration may consume: possession of
 * the signed cookie is the proof, and the id is an anonymous UUID that
 * can never be an account id.
 */
export async function getAnonymousLearnerId(): Promise<string | null> {
  const cookieStore = await cookies();
  const id = verifyIdentityCookie("anon-learner", cookieStore.get(LEARNER_COOKIE)?.value);
  return id && ANONYMOUS_ID_PATTERN.test(id) ? id : null;
}

/**
 * Current learner identity, in authority order:
 * 1. an actively entered demo student (signed demo cookie),
 * 2. the signed-in Neon Auth account (session-derived, never a cookie),
 * 3. the signed anonymous cookie.
 */
export async function getCurrentLearnerId(): Promise<string | null> {
  const studentSession = await getStudentSession();
  if (studentSession?.mode === "demo") return studentSession.id;
  const user = await getAuthenticatedUser();
  if (user) return user.id;
  if (studentSession) return studentSession.id;
  return getAnonymousLearnerId();
}

export async function getOrCreateLearnerId(): Promise<string> {
  const existing = await getCurrentLearnerId();
  if (existing) return existing;

  const learnerId = randomUUID();
  const cookieStore = await cookies();
  cookieStore.set(LEARNER_COOKIE, signIdentityCookie("anon-learner", learnerId), learnerCookieOptions());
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
 * Records the signed-in account for browser-local progress scoping after
 * sign-in. The trusted learner cookie is cleared, not pointed at the
 * account: from here identity is session-derived on every request. The
 * client-readable identity cookie is a scoping label only, never a
 * credential, and no server path trusts it.
 */
export async function setLearnerIdCookie(learnerId: string): Promise<void> {
  if (!LEARNER_ID_PATTERN.test(learnerId)) throw new TypeError("Invalid learner id.");
  const cookieStore = await cookies();
  cookieStore.delete(LEARNER_COOKIE);
  cookieStore.set("skillpath_identity", learnerId, { ...learnerCookieOptions(), httpOnly: false });
  // Signing in ends any active demo in this browser.
  cookieStore.delete("skillpath_demo_active_student");
  cookieStore.delete("skillpath_demo_active_teacher");
  cookieStore.delete("skillpath_demo_active");
}

/** Drops learner cookies so the next anonymous visit starts a fresh id. */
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

// Demo/anonymous mastery on serverless hosts: the filesystem is read-only
// (EROFS), so an in-memory mirror is the fallback store instead of a 500.
// Writes are serialised per learner so concurrent saves cannot interleave
// read-modify-write cycles. In tests the memory store is authoritative so
// suites never touch a real database or the repo .data directory.
const memoryMastery = new Map<string, ConceptMastery[]>();
const memoryVivaClaims = new Set<string>();
const learnerWriteQueues = new Map<string, Promise<void>>();

function useMemoryStore(): boolean {
  return process.env.NODE_ENV === "test";
}

async function withLearnerLock<T>(learnerId: string, operation: () => Promise<T>): Promise<T> {
  const previous = learnerWriteQueues.get(learnerId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => { release = resolve; });
  learnerWriteQueues.set(learnerId, previous.then(() => current));
  await previous;
  try {
    return await operation();
  } finally {
    release();
  }
}

function isFilesystemFailure(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error
    && ["EROFS", "EACCES", "EPERM", "ENOSPC", "EISDIR", "ENOTDIR"].includes(String((error as { code: unknown }).code)));
}

async function readFileMastery(learnerId: string): Promise<ConceptMastery[] | null> {
  try {
    const content = await readFile(masteryFilePath(learnerId), "utf8");
    const parsed: unknown = JSON.parse(content);
    if (!isConceptMasteryArray(parsed)) throw new Error("Stored learner mastery data is invalid.");
    return parsed;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return memoryMastery.get(learnerId) ?? null;
    }
    if (isFilesystemFailure(error)) return memoryMastery.get(learnerId) ?? null;
    throw error;
  }
}

export async function getLearnerMastery(learnerId: string): Promise<ConceptMastery[] | null> {
  if (useMemoryStore()) return memoryMastery.get(learnerId) ?? null;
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
  return withLearnerLock(learnerId, () => saveLearnerMasteryUnlocked(learnerId, mastery));
}

async function saveLearnerMasteryUnlocked(learnerId: string, mastery: readonly ConceptMastery[]): Promise<void> {
  if (useMemoryStore()) {
    if (!isConceptMasteryArray(mastery)) throw new TypeError("Invalid learner mastery data.");
    memoryMastery.set(learnerId, [...mastery]);
    return;
  }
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
      const recent = user?.id === learnerId
        ? await dbQuery<{ recorded_at: unknown }>(
          "select recorded_at from public.mastery_snapshots where learner_id = $1 and recorded_at > now() - interval '1 hour' limit 1",
          [learnerId],
        )
        : null;
      if (user?.id === learnerId && mastery.length > 0 && !recent?.[0]) {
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
  memoryMastery.set(learnerId, [...mastery]);
  try {
    const filePath = masteryFilePath(learnerId);
    const directory = path.dirname(filePath);
    await mkdir(directory, { recursive: true });
    const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify(mastery, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    await rename(temporaryPath, filePath);
  } catch (error) {
    // Read-only filesystem (serverless): the in-memory mirror above is
    // the store for this instance instead of failing the save.
    if (!isFilesystemFailure(error)) throw error;
  }
}

/** Deletes an anonymous learner's mastery + viva claims after migration. */
async function deleteAnonymousLearnerData(learnerId: string): Promise<void> {
  if (isNeonConfigured()) {
    await dbQuery("delete from public.learner_mastery where learner_id = $1", [learnerId]);
    await dbQuery("delete from public.learner_viva_attempts where learner_id = $1", [learnerId]);
    return;
  }
  try {
    await unlink(masteryFilePath(learnerId));
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
  }
  const directory = path.join(process.cwd(), ".data", "learner-mastery", "viva-attempts");
  let names: string[] = [];
  try {
    names = await readdir(directory);
  } catch {
    return;
  }
  for (const name of names) {
    if (name.startsWith(`${learnerId}-`) && name.endsWith(".json")) {
      await unlink(path.join(directory, name)).catch(() => undefined);
    }
  }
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
 * Moves anonymous progress onto a signed-in account at sign-in. Callers
 * must pass the id from getAnonymousLearnerId() — the HMAC-signed cookie
 * is the proof of possession. Extra guards, so a claimed id can never
 * drain another account even if a caller is tricked:
 * - the source must be an anonymous UUID shape,
 * - the source must not be a registered account (student_profiles),
 * - demo progress is never migrated,
 * - the anonymous rows are deleted after a successful move, so the same
 *   progress cannot be replayed into a second account.
 * Per concept the higher probability wins. Returns false when there was
 * nothing to move. Never throws: a failed migration must not block
 * sign-in, and the anonymous row is left untouched so a retry stays
 * possible.
 */
export async function migrateAnonymousMastery(fromLearnerId: string, toLearnerId: string): Promise<boolean> {
  if (fromLearnerId === toLearnerId) return false;
  if (!ANONYMOUS_ID_PATTERN.test(fromLearnerId) || !LEARNER_ID_PATTERN.test(toLearnerId)) return false;
  if (isNeonConfigured() && await isDemoStudentIdentity(fromLearnerId)) return false;
  try {
    if (isNeonConfigured()) {
      const accountRows = await dbQuery<{ id: unknown }>(
        "select id from public.student_profiles where id = $1",
        [fromLearnerId],
      );
      if (accountRows?.[0]) return false;
    }
    const source = await getLearnerMastery(fromLearnerId);
    const target = await getLearnerMastery(toLearnerId) ?? [];
    let moved = false;
    if (source && source.length > 0) {
      const mergedByConcept = new Map<string, ConceptMastery>();
      for (const item of [...target, ...source]) {
        const existing = mergedByConcept.get(item.conceptId);
        if (!existing || item.probability > existing.probability) mergedByConcept.set(item.conceptId, item);
        else if (item.probability === existing.probability && (item.updatedAt ?? "") > (existing.updatedAt ?? "")) mergedByConcept.set(item.conceptId, item);
      }
      await saveLearnerMastery(toLearnerId, [...mergedByConcept.values()]);
      moved = true;
    }
    try {
      await copyVivaAttempts(fromLearnerId, toLearnerId);
      moved = true;
    } catch (error) {
      console.error("Anonymous viva attempts could not be migrated.", error);
    }
    if (!moved) return false;
    try {
      await deleteAnonymousLearnerData(fromLearnerId);
    } catch (error) {
      // The merge already landed; a leftover anonymous row is inert
      // because the signed cookie is cleared at sign-in.
      console.error("Anonymous learner data could not be cleared after migration.", error);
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
  if (useMemoryStore()) {
    const key = `${learnerId}:${missionId}`;
    if (memoryVivaClaims.has(key)) return false;
    memoryVivaClaims.add(key);
    return true;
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
  const claimKey = `${learnerId}:${missionId}`;
  if (memoryVivaClaims.has(claimKey)) return false;
  try {
    const filePath = vivaAttemptFilePath(learnerId, missionId);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, `${JSON.stringify({ learnerId, missionId, countedAt: new Date().toISOString() })}\n`, {
      encoding: "utf8",
      flag: "wx",
    });
    memoryVivaClaims.add(claimKey);
    return true;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "EEXIST") return false;
    if (isFilesystemFailure(error)) {
      // Serverless read-only fs: claim in memory for this instance.
      memoryVivaClaims.add(claimKey);
      return true;
    }
    throw error;
  }
}

export async function releaseVivaAttemptClaim(learnerId: string, missionId: string): Promise<void> {
  memoryVivaClaims.delete(`${learnerId}:${missionId}`);
  if (useMemoryStore()) return;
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
    if (isFilesystemFailure(error)) return;
    throw error;
  }
}
