"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";

export function StudentSessionActions({ role = "student", email, demoMode }: { role?: "student" | "teacher"; email: string; demoMode: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setPending(true);
    setError("");
    try {
      // Demo sessions end at the demo-login route; signed-in accounts end at
      // the auth route, which also clears the demo cookies and learner cookie.
      const response = await fetch(demoMode
        ? (role === "student" ? "/api/student/demo-login" : "/api/teacher/demo-login")
        : "/api/auth/signout", { method: demoMode ? "DELETE" : "POST" });
      if (!response.ok) throw new Error("Could not sign out.");
      // Hard navigation so no cached workspace of this account renders
      // for the next person signing in on this browser.
      // Exiting a demo returns home; a signed-in account in this browser
      // is still signed in and its workspace is one click away.
      window.location.assign(demoMode ? "/" : `/login/${role}`);
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : "Could not sign out.");
      setPending(false);
    }
  }

  return <div className="flex flex-col items-end gap-2">
    <div className="flex flex-wrap items-center justify-end gap-2">
      {demoMode && <span className="border border-brand/30 bg-brand/[.06] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[.12em] text-brand">Demo mode</span>}
      <span className="text-xs text-muted">{email}</span>
      <button type="button" onClick={() => void signOut()} disabled={pending} className="inline-flex items-center gap-1.5 border border-[var(--line)] px-3 py-2 text-xs font-semibold text-white/75 hover:border-brand disabled:opacity-50"><LogOut size={14} />{pending ? "Signing out" : demoMode ? "Exit demo" : "Sign out"}</button>
    </div>
    {role === "student" && demoMode && <p className="text-[11px] text-muted">Progress is saved on this device until you sign in.</p>}
    {error && <p role="alert" className="text-xs text-[#ffb3aa]">{error}</p>}
  </div>;
}
