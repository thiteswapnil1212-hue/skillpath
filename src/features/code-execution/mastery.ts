import { LEARNING_CONFIG } from "@/config/learning";
import { updateConceptMastery } from "@/features/adaptive-learning/bkt";
import type { ConceptMastery } from "@/types/domain";

export const COUNTDOWN_MISSION_CONCEPTS = ["loops"] as const;

/** Concepts each arena mission practices. A submission updates only the
 * concepts of the mission that was submitted, so progress stays honest
 * per mission instead of always crediting “loops”. */
export const MISSION_CONCEPTS: Record<string, readonly string[]> = {
  "loop-count": COUNTDOWN_MISSION_CONCEPTS,
  "array-sum": ["array-iteration"],
  "reverse-string": ["loops"],
  "max-element": ["array-iteration"],
  "palindrome-check": ["loops"],
  "fizzbuzz": ["loops", "conditionals"],
  "factorial": ["loops"],
  "count-vowels": ["loops"],
  "second-largest": ["array-iteration"],
  "sort-array": ["array-iteration"],
  "store-a-score": ["variables"],
  "choose-a-route": ["conditionals"],
  "array-basics": ["arrays"],
  "function-helper": ["functions"],
  "array-walk": ["array-iteration"],
  "swap-pair": ["variables"],
  "celsius-to-fahrenheit": ["variables"],
  "rectangle-area": ["variables"],
  "grade-band": ["conditionals"],
  "leap-year": ["conditionals"],
  "sum-to-n": ["loops"],
  "count-digits": ["loops"],
  "count-occurrences": ["arrays"],
  "average-value": ["arrays"],
  "unique-values": ["arrays"],
  "is-even": ["functions"],
  "max-of-three": ["functions"],
  "repeat-string": ["functions"],
  "filter-positive": ["array-iteration"],
  "running-total": ["array-iteration"],
};

export function updateMissionMasteryFromSubmission(
  currentMastery: readonly ConceptMastery[],
  answeredCorrectly: boolean,
  now = new Date(),
  conceptIds: readonly string[] = COUNTDOWN_MISSION_CONCEPTS,
): ConceptMastery[] {
  const mastery = new Map(currentMastery.map((item) => [item.conceptId, item]));
  for (const conceptId of conceptIds) {
    const current = mastery.get(conceptId) ?? {
      conceptId,
      probability: LEARNING_CONFIG.bkt.initialMastery,
    };
    mastery.set(conceptId, updateConceptMastery(current, answeredCorrectly, LEARNING_CONFIG.bkt, now));
  }
  return [...mastery.values()];
}
