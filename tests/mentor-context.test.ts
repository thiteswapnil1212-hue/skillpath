import { describe, expect, it } from "vitest";
import { buildMentorHint, retrieveForMentor } from "@/features/ai-mentor/hints";

describe("mission-aware mentor context", () => {
  it("abstains on an out-of-scope question even inside a mission", () => {
    // Regression: the mission-concept guarantee used to inject the
    // array-iteration overview for this question. Abstention must win —
    // mission context never manufactures relevance.
    expect(retrieveForMentor("How do I bake bread at home?", "array-iteration")).toEqual([]);
    const hint = buildMentorHint("How do I bake bread at home?", "array-iteration");
    expect(hint.retrievedKnowledge).toEqual([]);
    expect(hint.generatedExplanation).toBeNull();
  });

  it("does not let mission context outrank a clearly stronger other concept", () => {
    // A loop question asked on an array-iteration mission: the loops
    // common-mistakes chunk scores far above the mission chunk, so pure
    // BM25 order stands and loops leads.
    const retrieved = retrieveForMentor(
      "My loop never ends, what update step am I missing?",
      "array-iteration",
    );
    expect(retrieved[0]?.chunk.id).toBe("loops#common-mistakes");
  });

  it("still leads with the mission concept for a mission-relevant question", () => {
    const retrieved = retrieveForMentor("What is an accumulator?", "array-iteration");
    expect(retrieved[0]?.chunk.conceptId).toBe("array-iteration");
  });

  it("promotes the mission chunk when it scores close to the top chunk", () => {
    // The functions chunk clears the threshold and scores within the
    // boost ratio of the top chunk, so mission context puts it first.
    const retrieved = retrieveForMentor("I am stuck, what should I check first?", "functions");
    expect(retrieved[0]?.chunk.conceptId).toBe("functions");
  });

  it("does not inject a mission chunk that is itself below the threshold", () => {
    // "I am stuck..." barely matches array-iteration (below threshold),
    // so nothing is injected and BM25 order stands.
    const retrieved = retrieveForMentor("I am stuck, what should I check first?", "array-iteration");
    expect(retrieved[0]?.chunk.conceptId).not.toBe("array-iteration");
  });

  it("keeps BM25 retrieval when the mission concept does not match at all", () => {
    const retrieved = retrieveForMentor("Why does my loop stop early?", "arrays");
    expect(retrieved[0]?.chunk.conceptId).toBe("loops");
    expect(retrieved.map(({ chunk }) => chunk.conceptId)).not.toContain("arrays");
  });

  it("does not duplicate a chunk when retrieval already finds it", () => {
    const retrieved = retrieveForMentor("What is an accumulator in a running total?", "array-iteration");
    const ids = retrieved.map(({ chunk }) => chunk.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(retrieved[0]?.chunk.conceptId).toBe("array-iteration");
  });

  it("falls back to plain BM25 retrieval without a concept", () => {
    const retrieved = retrieveForMentor("Why does my loop stop early?");
    expect(retrieved[0]?.chunk.conceptId).toBe("loops");
  });

  it("ignores an unknown concept id instead of inventing a note", () => {
    const retrieved = retrieveForMentor("Why does my loop stop early?", "not-a-concept");
    expect(retrieved.map(({ chunk }) => chunk.conceptId)).not.toContain("not-a-concept");
    expect(retrieved[0]?.chunk.conceptId).toBe("loops");
  });

  it("buildMentorHint surfaces the mission note in retrieved knowledge", () => {
    const hint = buildMentorHint("I am stuck, what should I check first?", "functions");
    expect(hint.retrievedKnowledge[0]?.relatedConceptIds).toContain("functions");
    expect(hint.retrievedKnowledge[0]?.sourceChunkIds?.[0]).toMatch(/^functions#/);
    // Heuristic path stays honest with no model configured.
    expect(hint.generatedExplanation).toBeNull();
    expect(hint.generatedExplanationAvailable).toBe(false);
  });
});
