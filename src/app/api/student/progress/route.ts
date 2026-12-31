import { dbQuery, isNeonConfigured, toIsoTimestamp } from "@/lib/neon/server";
import { getLearnerMastery } from "@/features/assessments/mastery-store";
import { listLearnerAttempts, listPublishedAssignments } from "@/features/teacher-portal/server-store";
import { listDemoStudentEvents } from "@/features/student-portal/events";
import { getStudentSession } from "@/lib/auth/student-session";
import { calculateStreakDays } from "@/features/teacher-analytics/summary";
import { LEARNING_CONFIG } from "@/config/learning";
import { apiFailure, apiSuccess } from "@/types/api";
import { persistenceErrorDetails } from "@/lib/persistence";

export async function GET(): Promise<Response> {
  const session = await getStudentSession();
  if (!session) return Response.json(apiFailure("STUDENT_AUTH_REQUIRED", "Sign in as a student to view your progress."), { status: 401 });

  try {
    const assignments = await listPublishedAssignments(session.mode === "demo");
    const attempts = await listLearnerAttempts(session.id, session.mode === "demo");
    const mastery = await getLearnerMastery(session.id) ?? [];
    let events = [] as Awaited<ReturnType<typeof listDemoStudentEvents>>;
    let lastActivityAt = session.lastActivityAt ?? null;

    if (session.mode === "demo") {
      events = await listDemoStudentEvents(session.id);
      lastActivityAt = events[0]?.occurredAt ?? attempts[0]?.submittedAt ?? session.lastActivityAt ?? null;
    } else {
      if (!isNeonConfigured()) throw new Error("Authenticated storage is unavailable.");
      await dbQuery(
        `insert into public.student_profiles (id, email, last_activity_at)
         values ($1, $2, now())
         on conflict (id) do update
           set last_activity_at = excluded.last_activity_at`,
        [session.id, session.email],
      );
      const data = await dbQuery<Record<string, unknown>>(
        `select id, learner_id, quiz_set_id, topic_id, event_type, concept_id, occurred_at, metadata
         from public.student_learning_events
         where learner_id = $1
         order by occurred_at desc
         limit 100`,
        [session.id],
      );
      events = (data ?? []).map((event) => ({ id: String(event.id), learnerId: String(event.learner_id), assignmentId: event.quiz_set_id ? String(event.quiz_set_id) : undefined, topicId: event.topic_id ? String(event.topic_id) : undefined, type: event.event_type as typeof events[number]["type"], conceptId: typeof event.concept_id === "string" ? event.concept_id : undefined, occurredAt: toIsoTimestamp(event.occurred_at) ?? "", metadata: event.metadata as Record<string, string | number | boolean> }));
      lastActivityAt = events[0]?.occurredAt ?? attempts[0]?.submittedAt ?? null;
    }

    const topics = [...new Map(assignments.map((assignment) => [assignment.topicId, assignment])).values()].map((topicAssignment) => {
      const topicAssignments = assignments.filter((assignment) => assignment.topicId === topicAssignment.topicId);
      const assignmentIds = new Set(topicAssignments.map((assignment) => assignment.id));
      const topicAttempts = attempts.filter((attempt) => assignmentIds.has(attempt.assignmentId));
      const diagnosticAttempts = topicAttempts.filter((attempt) => attempt.learningStage === "diagnostic");
      const practiceAttempts = topicAttempts.filter((attempt) => attempt.learningStage === "practice");
      const score = (attempt: typeof topicAttempts[number]) => attempt.total > 0 ? attempt.score / attempt.total : 0;
      const completed = practiceAttempts.some((attempt) => score(attempt) >= LEARNING_CONFIG.masteryThreshold);
      const weakConceptCounts = new Map<string, number>();
      for (const attempt of topicAttempts) for (const response of attempt.responses) {
        if (!response.correct) {
          const concept = response.conceptId || response.topic || topicAssignment.topic;
          weakConceptCounts.set(concept, (weakConceptCounts.get(concept) ?? 0) + 1);
        }
      }
      const weakConcepts = [...weakConceptCounts.entries()].sort((left, right) => right[1] - left[1]).map(([conceptId, incorrectResponses]) => ({ conceptId, incorrectResponses }));
      return {
        topicId: topicAssignment.topicId,
        subject: topicAssignment.subject,
        topic: topicAssignment.topic,
        title: topicAssignment.title,
        diagnosticAssignmentId: topicAssignments.find((assignment) => assignment.learningStage === "diagnostic")?.id ?? null,
        practiceAssignmentIds: topicAssignments.filter((assignment) => assignment.learningStage === "practice").map((assignment) => assignment.id),
        diagnosticAttempts: diagnosticAttempts.length,
        practiceAttempts: practiceAttempts.length,
        latestScore: topicAttempts[0] ? { score: topicAttempts[0].score, total: topicAttempts[0].total, stage: topicAttempts[0].learningStage ?? "diagnostic" } : null,
        started: events.some((event) => event.topicId === topicAssignment.topicId && event.type === "topic_opened") || topicAttempts.length > 0,
        completed,
        weakConcepts,
        lastActivityAt: topicAttempts[0]?.submittedAt ?? events.find((event) => event.topicId === topicAssignment.topicId)?.occurredAt ?? null,
      };
    });
    const diagnosticAttempts = attempts.filter((attempt) => attempt.learningStage === "diagnostic");
    const practiceAttempts = attempts.filter((attempt) => attempt.learningStage === "practice");
    const average = (items: typeof attempts) => items.length === 0 ? null : Math.round(items.reduce((sum, item) => sum + (item.total ? item.score / item.total : 0), 0) / items.length * 100);
    const activity = [
      ...attempts.map((attempt) => ({ id: attempt.id, type: "assessment" as const, assignmentId: attempt.assignmentId, learningStage: attempt.learningStage ?? "diagnostic", score: attempt.score, total: attempt.total, occurredAt: attempt.submittedAt })),
      ...events.map((event) => ({ id: event.id, type: event.type, assignmentId: event.assignmentId, topicId: event.topicId, conceptId: event.conceptId ?? null, occurredAt: event.occurredAt })),
    ].sort((left, right) => right.occurredAt.localeCompare(left.occurredAt)).slice(0, 12);
    const nextTopic = topics.find((topic) => !topic.completed);

    // Streak from real activity days (events + attempts); mastery timeline from
    // the mastery_snapshots table (signed-in learners) or a single today point
    // for demo learners, whose snapshots live only in this browser.
    const activeDates = [...new Set([...events.map((event) => event.occurredAt.slice(0, 10)), ...attempts.map((attempt) => attempt.submittedAt.slice(0, 10))])];
    const streakDays = calculateStreakDays(activeDates);
    let masteryTimeline: { date: string; mastery: Record<string, number> }[] = [];
    if (session.mode === "demo") {
      masteryTimeline = mastery.length ? [{ date: new Date().toISOString().slice(0, 10), mastery: Object.fromEntries(mastery.map((item) => [item.conceptId, item.probability])) }] : [];
    } else {
      try {
        if (isNeonConfigured()) {
          const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
          const snapshots = await dbQuery<Record<string, unknown>>(
            `select concept_id, probability, recorded_at
             from public.mastery_snapshots
             where learner_id = $1 and recorded_at >= $2
             order by recorded_at asc
             limit 1000`,
            [session.id, since],
          );
          if (snapshots) {
            const byDay = new Map<string, Record<string, number>>();
            for (const snapshot of snapshots) {
              const day = (toIsoTimestamp(snapshot.recorded_at) ?? "").slice(0, 10);
              if (!day) continue;
              const dayMastery = byDay.get(day) ?? {};
              dayMastery[String(snapshot.concept_id)] = Number(snapshot.probability);
              byDay.set(day, dayMastery);
            }
            masteryTimeline = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, dayMastery]) => ({ date, mastery: dayMastery }));
          }
        }
      } catch {
        // The timeline is best-effort: a missing mastery_snapshots table
        // must not break progress.
        masteryTimeline = [];
      }
    }

    // Counters derive from the same mastery record the workspace shows, so
    // check-in/mission progress counts even with no teacher assignments.
    const conceptsTotal = mastery.length;
    const conceptsCompleted = mastery.filter((item) => item.probability >= LEARNING_CONFIG.masteryThreshold).length;
    if (masteryTimeline.length === 0 && mastery.length > 0) {
      masteryTimeline = [{ date: new Date().toISOString().slice(0, 10), mastery: Object.fromEntries(mastery.map((item) => [item.conceptId, item.probability])) }];
    }
    const assignmentWeak = topics.flatMap((topic) => topic.weakConcepts.map((concept) => ({ ...concept, topicId: topic.topicId, topic: topic.topic, subject: topic.subject })));
    const masteryWeak = mastery.filter((item) => item.probability < LEARNING_CONFIG.masteryThreshold)
      .sort((a, b) => a.probability - b.probability)
      .map((item) => ({ conceptId: item.conceptId, incorrectResponses: 1, topicId: "", topic: "Check-in", subject: "Concepts" }));
    return Response.json(apiSuccess({
      profile: { id: session.id, email: session.email, mode: session.mode, lastActivityAt },
      summary: {
        availableTopics: topics.length,
        startedTopics: topics.filter((topic) => topic.started).length,
        completedTopics: topics.filter((topic) => topic.completed).length,
        completionPercent: topics.length ? Math.round(topics.filter((topic) => topic.completed).length / topics.length * 100) : 0,
        conceptsCompleted,
        conceptsTotal,
        diagnosticAverage: average(diagnosticAttempts),
        practiceAverage: average(practiceAttempts) ?? average(diagnosticAttempts),
      },
      topics,
      mastery,
      masteryTimeline,
      streakDays,
      weakConcepts: (assignmentWeak.length ? assignmentWeak : masteryWeak).sort((left, right) => right.incorrectResponses - left.incorrectResponses),
      recentActivity: activity,
      recommendedNext: nextTopic ? { topicId: nextTopic.topicId, topic: nextTopic.topic, subject: nextTopic.topic, stage: nextTopic.diagnosticAttempts === 0 ? "diagnostic" : "practice" } : null,
    }));
  } catch (error) {
    const failure = persistenceErrorDetails(error, "STUDENT_PROGRESS_READ_FAILED", error instanceof Error ? error.message : "Student progress could not be loaded.");
    return Response.json(apiFailure(failure.code, failure.message), { status: failure.status });
  }
}
