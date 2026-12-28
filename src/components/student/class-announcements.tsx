"use client";

import { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import { readAnnouncements, type ClassAnnouncement } from "@/features/classes/announcements";

export function ClassAnnouncements({ scope }: { scope: string | null }) {
  const [announcements, setAnnouncements] = useState<ClassAnnouncement[] | null>(null);

  useEffect(() => {
    // No scope (signed-in student): browser-local announcements belong to
    // the demo or to a teacher on this device, never to this account.
    setAnnouncements(scope ? readAnnouncements(scope) : []);
  }, [scope]);

  if (announcements === null) return null;

  return (
    <SectionCard>
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink"><Megaphone size={17} className="text-brand" />Class announcements</h2>
      {announcements.length === 0 ? (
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
