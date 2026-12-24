import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { MasteryList } from "@/components/student/mastery-list";
import { requireWorkspaceRole } from "@/lib/auth/require-workspace-role";
import { PublishedAssignments } from "@/components/student/published-assignments";
import { StudentSessionActions } from "@/components/student/student-session-actions";
import { getStudentSession } from "@/lib/auth/student-session";
import { MasteryGraph } from "@/components/student/mastery-graph";
import { ExportProgress } from "@/components/student/export-progress";
import { ClassAnnouncements } from "@/components/student/class-announcements";
import { DailyAndMistakes } from "@/components/student/daily-and-mistakes";
import Link from "next/link";

export const metadata: Metadata = { title: "Student workspace" };

export default async function StudentPage() {
  await requireWorkspaceRole("student");
  const session = await getStudentSession();
  if (!session) redirect("/login/student");

  return (
    <PageLayout>
      <PageIntro eyebrow="Student workspace" title={`Welcome, ${session.email || "learner"}.`} description="Your published topics, assessments, and progress are tied to this student profile.">
        <StudentSessionActions email={session.email} demoMode={session.mode === "demo"} />
      </PageIntro>
      <div className="space-y-5">
        <ClassAnnouncements />
        <DailyAndMistakes />
        <p className="border border-[var(--line)] bg-[var(--panel)] px-5 py-4 text-xs leading-5 text-muted">
          Mata-pita ke liye hafte ki simple report: <Link href="/parent-report" className="font-bold text-brand hover:text-brand-dark">Parent report kholo</Link> — WhatsApp par bhejna ya print karna, dono ho sakta hai.
        </p>
        <PublishedAssignments />
        <MasteryList learnerId={session.id} demoMode={session.mode === "demo"} />
        <MasteryGraph learnerId={session.id} />
        <ExportProgress learnerId={session.id} />
        <p className="border border-[var(--line)] bg-[var(--panel)] px-5 py-4 text-xs leading-5 text-muted">Progress and recommendations are based on saved assessment responses. Opening a topic alone does not mark it complete.</p>
      </div>
    </PageLayout>
  );
}
