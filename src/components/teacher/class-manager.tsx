"use client";

import { useEffect, useState } from "react";
import { Check, Copy, UsersRound } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import type { ApiResponse } from "@/types/api";

type TeacherClass = { id: string; name: string; inviteCode: string; createdAt: string };
type ClassMember = { classId: string; learnerId: string; learnerEmail: string | null; joinedAt: string };

export function ClassManager() {
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [name, setName] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [members, setMembers] = useState<Record<string, ClassMember[]>>({});
  const [membersLoadingId, setMembersLoadingId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/teacher/classes", { cache: "no-store" });
        const payload = await response.json() as ApiResponse<{ classes: TeacherClass[] }>;
        if (!response.ok || !payload.ok) throw new Error(payload.ok ? "Classes could not be loaded." : payload.error.message);
        if (active) setClasses(payload.data.classes);
      } catch (error) {
        if (active) setError(error instanceof Error ? error.message : "Classes could not be loaded.");
      } finally {
        if (active) setLoaded(true);
      }
    };
    void load();
    return () => { active = false; };
  }, []);

  async function createClass(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/teacher/classes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim() }) });
      const payload = await response.json() as ApiResponse<{ class: TeacherClass }>;
      if (!response.ok || !payload.ok) throw new Error(payload.ok ? "The class could not be created." : payload.error.message);
      setClasses((current) => [payload.data.class, ...current]);
      setName("");
      setMessage(`Class "${payload.data.class.name}" created. Share its invite code with your students.`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "The class could not be created.");
    } finally {
      setCreating(false);
    }
  }

  async function toggleMembers(classId: string) {
    if (expandedId === classId) { setExpandedId(null); return; }
    setExpandedId(classId);
    if (members[classId]) return;
    setMembersLoadingId(classId);
    try {
      const response = await fetch(`/api/teacher/classes/${encodeURIComponent(classId)}/members`, { cache: "no-store" });
      const payload = await response.json() as ApiResponse<{ members: ClassMember[] }>;
      if (!response.ok || !payload.ok) throw new Error(payload.ok ? "Members could not be loaded." : payload.error.message);
      setMembers((current) => ({ ...current, [classId]: payload.data.members }));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Members could not be loaded.");
    } finally {
      setMembersLoadingId(null);
    }
  }

  async function copyInviteCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode((current) => current === code ? "" : current), 2000);
    } catch {
      setError("Copy the invite code from the text shown.");
    }
  }

  return (
    <SectionCard>
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><UsersRound size={18} /></span>
        <div>
          <h2 className="text-lg font-bold text-ink">Classes</h2>
          <p className="mt-1 text-xs text-muted">Create a class, share its invite code, and publish assignments to that class only.</p>
        </div>
      </div>
      <form onSubmit={(event) => void createClass(event)} className="mt-4 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="class-name">Class name</label>
        <input id="class-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="e.g. B.E. AI & DS — Division A" className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[#0b0d0f] px-3 py-2.5 text-sm text-ink outline-none focus:border-brand" />
        <button type="submit" disabled={creating || !name.trim()} className="rounded-lg bg-brand px-4 py-2.5 text-xs font-bold text-[#171411] hover:bg-brand-dark disabled:opacity-50">Create class</button>
      </form>
      {message && <p role="status" className="mt-3 text-xs leading-5 text-[#e8bd64]">{message}</p>}
      {error && <p role="alert" className="mt-3 text-xs leading-5 text-[#ffb3aa]">{error}</p>}
      {!loaded ? <p role="status" className="mt-4 text-sm text-muted">Loading classes…</p> : error ? null : classes.length === 0 ? (
        <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm text-muted">No classes yet. Create your first class above — students join with its invite code.</p>
      ) : (
        <div className="mt-4 divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {classes.map((item) => {
            const expanded = expandedId === item.id;
            const classMembers = members[item.id] ?? [];
            return <div key={item.id} className="py-4 first:pt-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink">{item.name}</p>
                  <p className="mt-1 text-[11px] text-muted">Invite code: <code className="font-mono text-xs text-brand">{item.inviteCode}</code></p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => void copyInviteCode(item.inviteCode)} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2.5 text-xs font-semibold text-white/75 hover:border-brand">{copiedCode === item.inviteCode ? <Check size={13} /> : <Copy size={13} />}{copiedCode === item.inviteCode ? "Copied" : "Copy code"}</button>
                  <button type="button" aria-expanded={expanded} onClick={() => void toggleMembers(item.id)} className="rounded-lg border border-[var(--line)] px-3 py-2.5 text-xs font-semibold text-brand hover:border-brand">{expanded ? "Hide members" : "Members"}</button>
                </div>
              </div>
              {expanded && (membersLoadingId === item.id && !members[item.id] ? <p className="mt-3 text-xs text-muted">Loading members…</p> : classMembers.length === 0 ? <p className="mt-3 text-xs text-muted">No students have joined with this invite code yet.</p> : <ul className="mt-3 space-y-1">{classMembers.map((member) => <li key={member.learnerId} className="text-xs text-white/75">{member.learnerEmail ?? member.learnerId} <span className="text-white/40">· joined {new Date(member.joinedAt).toLocaleDateString()}</span></li>)}</ul>)}
            </div>;
          })}
        </div>
      )}
    </SectionCard>
  );
}
