"use client";

import { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import { readAnnouncements, type ClassAnnouncement } from "@/features/classes/announcements";
import type { ApiResponse } from "@/types/api";

/**
 * scope "demo": browser-local demo announcements, labelled device-only.
 * scope null: signed-in student — announcements come from the server,
 * scoped to classes the student belongs to. A load failure is shown as
 * an error, never as a fake "no announcements" empty state.
 */
export function ClassAnnouncements({ scope }: { scope: string | null }) {
  const [announcements, setAnnouncements] = useState<ClassAnnouncement[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (scope === "demo") {
      setAnnouncements(readAnnouncements(scope));
      return;
    }
    let active = true;
    fetch("/api/student/announcements", { cache: "no-store" })
      .then((response) => response.json() as Promise<ApiResponse<{ announcements: ClassAnnouncement[] }>>)
      .then((payload) => {
        if (!active) return;
        if (payload.ok) {
          setAnnouncements(payload.data.announcements);
        } else {
          setError(payload.error.message);
          setAnnouncements([]);
        }
      })
      .catch(() => {
        if (!active) return;
        setError("Announcements could not be loaded.");
        setAnnouncements([]);
      });
    return () => { active = false; };
  }, [scope]);

  if (announcements === null) return null;

  return (
    <SectionCard>
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink"><Megaphone size={17} className="text-brand" />Class announcements</h2>
      {scope === "demo" && (
        <p className="mt-2 text-xs leading-5 text-muted">Demo mode: these are saved on this device only.</p>
      )}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-[#ffb3aa]">{error}</p>
      ) : announcements.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No announcements from your teacher yet. New posts will appear here.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--line)]">
          {announcements.map((item) => (
            <li key={item.id} className="py-3 first:pt-1">
              <p className="text-sm font-semibold text-ink">{item.title}</p>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-white/75">{item.body}</p>
              <p className="mt-1 text-[11px] text-muted">{item.className ?? "All classes"} · {new Date(item.createdAt).toLocaleString()}</p>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
