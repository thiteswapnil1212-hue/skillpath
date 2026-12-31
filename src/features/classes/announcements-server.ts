import { randomUUID } from "node:crypto";
import { dbQuery, isNeonConfigured } from "@/lib/neon/server";
import type { ClassAnnouncement } from "./announcements";

/**
 * Database-backed class announcements (migration 0002). Signed-in
 * teachers post to their own classes (or all of their classes);
 * signed-in students read announcements for classes they belong to.
 * Demo announcements stay browser-local and are labelled as such in
 * the UI — they never reach this module.
 */

export class AnnouncementsUnavailableError extends Error {
  readonly code = "ANNOUNCEMENTS_UNAVAILABLE";
  constructor(message = "Announcements need the database migration (0002) and Neon configuration.") {
    super(message);
    this.name = "AnnouncementsUnavailableError";
  }
}

function requireDatabase(): void {
  if (!isNeonConfigured()) throw new AnnouncementsUnavailableError();
}

function rowToAnnouncement(row: Record<string, unknown>): ClassAnnouncement {
  return {
    id: String(row.id),
    classId: typeof row.class_id === "string" ? row.class_id : null,
    className: typeof row.class_name === "string" ? row.class_name : null,
    title: String(row.title),
    body: String(row.body),
    createdAt: row.created_at instanceof Date
      ? row.created_at.toISOString()
      : String(row.created_at),
  };
}

const ANNOUNCEMENT_COLUMNS = "a.id, a.class_id, c.name as class_name, a.title, a.body, a.created_at";

export async function listTeacherAnnouncements(ownerId: string): Promise<ClassAnnouncement[]> {
  requireDatabase();
  const rows = await dbQuery<Record<string, unknown>>(
    `select ${ANNOUNCEMENT_COLUMNS}
     from public.class_announcements a
     left join public.classes c on c.id = a.class_id
     where a.owner_id = $1
     order by a.created_at desc
     limit 50`,
    [ownerId],
  );
  return (rows ?? []).map(rowToAnnouncement);
}

export async function createTeacherAnnouncement(
  ownerId: string,
  input: { classId: string | null; title: string; body: string },
): Promise<ClassAnnouncement> {
  requireDatabase();
  const id = randomUUID();
  // The insert only lands when the class (if any) belongs to this
  // teacher — ownership is a predicate on the write itself.
  const rows = await dbQuery<Record<string, unknown>>(
    `insert into public.class_announcements (id, owner_id, class_id, title, body)
     select $1, $2, $3, $4, $5
     where $3::uuid is null
        or exists (select 1 from public.classes c where c.id = $3 and c.owner_id = $2)
     returning id, class_id, title, body, created_at`,
    [id, ownerId, input.classId, input.title, input.body],
  );
  if (!rows?.[0]) {
    throw new Error("That class does not belong to this teacher. Nothing was posted.");
  }
  const created = rowToAnnouncement(rows[0]);
  if (input.classId) {
    const classRows = await dbQuery<Record<string, unknown>>(
      "select name from public.classes where id = $1 and owner_id = $2",
      [input.classId, ownerId],
    );
    created.className = classRows?.[0] ? String(classRows[0].name) : null;
  }
  return created;
}

export async function deleteTeacherAnnouncement(ownerId: string, id: string): Promise<boolean> {
  requireDatabase();
  const rows = await dbQuery<{ id: unknown }>(
    "delete from public.class_announcements where id = $1 and owner_id = $2 returning id",
    [id, ownerId],
  );
  return Boolean(rows?.[0]);
}

export async function listStudentAnnouncements(learnerId: string): Promise<ClassAnnouncement[]> {
  requireDatabase();
  // Announcements for classes the student belongs to, plus the owning
  // teacher's "all my classes" posts (class_id null) when the student
  // is in any of that teacher's classes.
  const rows = await dbQuery<Record<string, unknown>>(
    `select ${ANNOUNCEMENT_COLUMNS}
     from public.class_announcements a
     left join public.classes c on c.id = a.class_id
     where exists (
       select 1
       from public.class_members cm
       join public.classes member_class on member_class.id = cm.class_id
       where cm.learner_id = $1
         and (
           a.class_id = cm.class_id
           or (a.class_id is null and member_class.owner_id = a.owner_id)
         )
     )
     order by a.created_at desc
     limit 50`,
    [learnerId],
  );
  return (rows ?? []).map(rowToAnnouncement);
}
