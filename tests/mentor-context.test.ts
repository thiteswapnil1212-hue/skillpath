import { describe, expect, it } from "vitest";
import { buildMentorHint, retrieveForMentor } from "@/features/ai-mentor/hints";

describe("mission-aware mentor context", () => {
  it("guarantees the mission concept note a retrieval slot", () => {
    // A question with no keyword overlap with the array-iteration note
    // still surfaces it when the learner is on an array-iteration mission.
    const retrieved = retrieveForMentor("I am stuck, what should I check first?", "array-iteration");
    expect(retrieved[0]?.note.id).toBe("array-iteration");
  });

  it("keeps keyword retrieval for the second slot", () => {
    const retrieved = retrieveForMentor("Why does my loop stop early?", "arrays");
    expect(retrieved[0]?.note.id).toBe("arrays");
    expect(retrieved.map(({ note }) => note.id)).toContain("loops");
  });

  it("does not duplicate the mission note when keywords already find it", () => {
    const retrieved = retrieveForMentor("What is an accumulator in a running total?", "array-iteration");
    const ids = retrieved.map(({ note }) => note.id);
    expect(ids.filter((id) => id === "array-iteration")).toHaveLength(1);
  });

  it("falls back to plain keyword retrieval without a concept", () => {
    const retrieved = retrieveForMentor("Why does my loop stop early?");
    expect(retrieved[0]?.note.id).toBe("loops");
  });

  it("ignores an unknown concept id instead of inventing a note", () => {
    const retrieved = retrieveForMentor("Why does my loop stop early?", "not-a-concept");
    expect(retrieved.map(({ note }) => note.id)).not.toContain("not-a-concept");
    expect(retrieved[0]?.note.id).toBe("loops");
  });

  it("buildMentorHint surfaces the mission note in retrieved knowledge", () => {
    const hint = buildMentorHint("I am stuck, what should I check first?", "functions");
    expect(hint.retrievedKnowledge[0]?.relatedConceptIds).toContain("functions");
    // Heuristic path stays honest with no model configured.
    expect(hint.generatedExplanation).toBeNull();
    expect(hint.generatedExplanationAvailable).toBe(false);
  });
});
