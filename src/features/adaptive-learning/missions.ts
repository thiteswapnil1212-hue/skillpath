import type { ConceptId, LearningMission } from "@/types/domain";
import { isConceptEligible } from "./concept-graph";

export interface MissionSelection {
  mission: LearningMission;
  targetMastery: number;
}

export type MissionRecommendation =
  | { kind: "mission"; mission: LearningMission; targetMastery: number }
  | { kind: "all-mastered" }
  | { kind: "none" };

const DIFFICULTY_RANK: Record<LearningMission["difficulty"], number> = {
  starter: 0,
  developing: 1,
  stretch: 2,
};

/**
 * Recommends the next mission: the least-mastered concept whose
 * prerequisites have reached threshold, preferring easier and shorter
 * missions within that concept, and missions not already completed when
 * completion is known. When every concept in the mission list has reached
 * threshold, reports "all-mastered" instead of recommending the same
 * least-mastered mission forever.
 */
export function recommendNextMission(
  missions: readonly LearningMission[],
  masteryByConcept: Readonly<Record<ConceptId, number>>,
  threshold = 0.65,
  completedMissionIds: readonly string[] = [],
): MissionRecommendation {
  if (missions.length === 0) return { kind: "none" };

  const conceptIds = [...new Set(missions.map((mission) => mission.conceptId))];
  if (conceptIds.every((conceptId) => (masteryByConcept[conceptId] ?? 0) >= threshold)) {
    return { kind: "all-mastered" };
  }

  const completed = new Set(completedMissionIds);
  const eligible = missions
    .filter((mission) => isConceptEligible(mission.conceptId, masteryByConcept, threshold))
    .map((mission) => ({ mission, targetMastery: masteryByConcept[mission.conceptId] ?? 0 }))
    .sort((a, b) =>
      a.targetMastery - b.targetMastery
      || Number(completed.has(a.mission.id)) - Number(completed.has(b.mission.id))
      || DIFFICULTY_RANK[a.mission.difficulty] - DIFFICULTY_RANK[b.mission.difficulty]
      || a.mission.estimatedMinutes - b.mission.estimatedMinutes
      || a.mission.id.localeCompare(b.mission.id));

  const next = eligible[0];
  return next ? { kind: "mission", mission: next.mission, targetMastery: next.targetMastery } : { kind: "none" };
}

/** Picks the least-mastered mission whose prerequisites have reached threshold. */
export function selectNextMission(
  missions: readonly LearningMission[],
  masteryByConcept: Readonly<Record<ConceptId, number>>,
  threshold = 0.65,
  completedMissionIds: readonly string[] = [],
): MissionSelection | null {
  const recommendation = recommendNextMission(missions, masteryByConcept, threshold, completedMissionIds);
  return recommendation.kind === "mission"
    ? { mission: recommendation.mission, targetMastery: recommendation.targetMastery }
    : null;
}
