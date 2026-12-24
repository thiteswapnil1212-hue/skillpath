"use client";

import { useEffect, useState } from "react";
import { Megaphone, Trash2 } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import {
  readAnnouncements,
  withAnnouncement,
  withoutAnnouncement,
  writeAnnouncements,
  type ClassAnnouncement,
} from "@/features/classes/announcements";
import type { ApiResponse } from "@/types/api";
import { WhatsAppShareButton } from "@/components/teacher/whatsapp-share";
import { announcementShareText } from "@/features/growth/helpers";

export function AnnouncementsPanel() {
  const [announcements, setAnnouncements] = useState<ClassAnnouncement[]>([]);
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [classId, setClassId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setAnnouncements(readAnnouncements());
    let active = true;
    fetch("/api/teacher/classes", { cache: "no-store" })
      .then((response) => response.json() as Promise<ApiResponse<{ classes: Array<{ id: string; name: string }> }>>)
      .then((payload) => { if (active && payload.ok) setClasses(payload.data.classes); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  function post(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !body.trim()) return;
    const selected = classes.find((item) => item.id === classId);
    const next = withAnnouncement(announcements, {
      id: crypto.randomUUID(),
      classId: selected?.id ?? null,
      className: selected?.name ?? null,
      title: title.trim(),
      body: body.trim(),
      createdAt: new Date().toISOString(),
    });
    setAnnouncements(next);
    writeAnnouncements(next);
    setTitle("");
    setBody("");
    setMessage("Announcement posted. It is saved on this device and shows in the student workspace on this browser until the database is connected.");
  }

  function remove(id: string) {
    const next = withoutAnnouncement(announcements, id);
    setAnnouncements(next);
    writeAnnouncements(next);
  }

  return (
    <SectionCard>
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><Megaphone size={18} /></span>
        <div>
          <h2 className="text-lg font-bold text-ink">Class announcements</h2>
          <p className="mt-1 text-xs leading-5 text-muted">Post a note for your class — a deadline reminder, what to revise, where to meet. Saved on this device for now; use Share on WhatsApp to send it to your class group yourself (SkillPath never sends it).</p>
        </div>
      </div>
      <form onSubmit={post} className="mt-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <label className="text-xs text-muted">Title
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="e.g. Loops quiz due Friday" className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0b0d0f] px-3 py-2.5 text-sm text-ink outline-none focus:border-brand" />
          </label>
          <label className="text-xs text-muted">For
            <select value={classId} onChange={(event) => setClassId(event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-2.5 text-xs font-semibold text-ink">
              <option value="">All my classes</option>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        </div>
        <label className="block text-xs text-muted">Message
          <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={1000} rows={3} placeholder="What should students know or do next?" className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0b0d0f] px-3 py-2.5 text-sm text-ink outline-none focus:border-brand" />
        </label>
        <button type="submit" disabled={!title.trim() || !body.trim()} className="rounded-lg bg-brand px-4 py-2.5 text-xs font-bold text-[#171411] hover:bg-brand-dark disabled:opacity-50">Post announcement</button>
      </form>
      {message && <p role="status" className="mt-3 text-xs leading-5 text-[#e8bd64]">{message}</p>}
      {announcements.length === 0 ? (
        <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm text-muted">No announcements yet. Your first post will appear here and in the student workspace.</p>
      ) : (
        <ul className="mt-4 divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {announcements.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-semibold text-ink">{item.title}</p>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-white/75">{item.body}</p>
                <p className="mt-1 text-[11px] text-muted">{item.className ?? "All my classes"} · {new Date(item.createdAt).toLocaleString()}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <WhatsAppShareButton text={announcementShareText(item.title, item.body)} />
                <button type="button" aria-label={`Delete announcement ${item.title}`} onClick={() => remove(item.id)} className="rounded-lg border border-[var(--line)] p-2.5 text-white/60 hover:border-[#b35c53] hover:text-[#ffb3aa]"><Trash2 size={13} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
