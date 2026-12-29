import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { SectionCard } from "@/components/ui/section-card";
import { AssignmentStudio } from "@/components/teacher/assignment-studio";
import { ClassManager } from "@/components/teacher/class-manager";
import { TeacherAnalytics } from "@/components/teacher/teacher-analytics";
import { ExecutionUsagePanel } from "@/components/teacher/execution-usage-panel";
import { StudentSessionActions } from "@/components/student/student-session-actions";
import { IntegrityReviewQueue } from "@/components/teacher/integrity-review-queue";
import { ClassInsights } from "@/components/teacher/class-insights";
import { QuizBuilder } from "@/components/teacher/quiz-builder";
import { AnnouncementsPanel } from "@/components/teacher/announcements-panel";
import { requireWorkspaceRole } from "@/lib/auth/require-workspace-role";
import { getTeacherSession } from "@/lib/auth/teacher-session";

export const metadata: Metadata = { title: "Teacher workspace" };

export default async function TeacherPage() {
  await requireWorkspaceRole("teacher");
  const session = await getTeacherSession();
  if (!session) redirect("/login/teacher");

  return <PageLayout>
    <PageIntro eyebrow="Teacher workspace" title="Plan, assign, and track." description="Create classes and quizzes, then see which concepts your students need next.">
      <StudentSessionActions role="teacher" email={session.email} demoMode={session.mode === "demo"} />
    </PageIntro>
    <div className="space-y-6">
      {session.mode === "demo" && (
        <p role="status" className="border border-[#6b5527] bg-[#29200f] px-4 py-3 text-sm leading-6 text-[#e8bd64]">
          <strong>Demo mode.</strong> Sample class and sample data, separate from any signed-in account. Use Exit demo above to return.
        </p>
      )}
      <SectionCard className="relative isolate overflow-hidden border-brand/20 bg-[radial-gradient(circle_at_86%_20%,rgba(232,185,106,.16),transparent_32%),linear-gradient(135deg,rgba(31,36,41,.96),rgba(12,15,18,.98))] p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-20 -top-24 -z-10 size-64 rounded-full bg-brand/10 blur-3xl" />
        <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-brand"><Sparkles size={15} /><span className="text-[10px] font-bold uppercase tracking-[.18em]">Lesson builder</span></div>
            <h2 className="mt-4 text-2xl font-semibold tracking-[-.04em] text-ink sm:text-3xl">Create a quiz from your notes.</h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted">Upload course material, review the draft questions, and publish when they are ready.</p>
          </div>
          <div className="grid grid-cols-3 gap-2 lg:min-w-[330px]">
            {[{ step: "01", label: "Add content" }, { step: "02", label: "Review questions" }, { step: "03", label: "Publish" }].map((item) => <div key={item.step} className="rounded-xl border border-white/10 bg-black/20 px-3 py-3"><span className="text-[10px] font-bold text-brand">{item.step}</span><p className="mt-2 text-[11px] font-semibold leading-4 text-white/75">{item.label}</p></div>)}
          </div>
        </div>
      </SectionCard>

      <SectionCard>
        <details id="teacher-how-to">
          <summary className="cursor-pointer text-lg font-bold text-ink">How to use this workspace</summary>
        <ol className="mt-3 grid gap-3 text-sm leading-6 text-muted sm:grid-cols-2 xl:grid-cols-4">
          <li><strong className="text-ink">1. Create a class</strong> below and share its invite code — students join with that code.</li>
          <li><strong className="text-ink">2. Assign work</strong> with the quiz builder or the assignment studio, to one class or everyone, with a due date if you want one.</li>
          <li><strong className="text-ink">3. Track progress</strong> in the class overview, weak-concept heatmap, and learner drill-down.</li>
          <li><strong className="text-ink">4. Follow up</strong> with announcements and the learners-to-check-in list.</li>
        </ol>
        {session.mode === "demo" && <p className="mt-3 border-t border-[var(--line)] pt-3 text-xs leading-5 text-muted">Demo workspace with sample data.</p>}
        </details>
      </SectionCard>

      <ClassInsights />
      <QuizBuilder />
      <AssignmentStudio />
      <ClassManager />
      <AnnouncementsPanel scope={session.mode === "demo" ? "demo" : session.id} />
      <IntegrityReviewQueue />
      <section id="student-progress" className="scroll-mt-6 space-y-3">
        <div>
          <h2 className="text-xl font-bold text-ink">Student results and analysis</h2>
          <p className="mt-1 text-sm text-muted">Review submitted scores, question-by-question answers, explanations, and concepts to revisit.</p>
        </div>
        <TeacherAnalytics />
      </section>
      <ExecutionUsagePanel />
    </div>
  </PageLayout>;
}
