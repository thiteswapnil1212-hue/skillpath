import { describe, expect, it } from "vitest";
import {
  CONCEPT_CHUNKS,
  RETRIEVAL_SCORE_THRESHOLD,
  bestChunkForConcept,
  chunkConceptNotes,
  retrieveConceptChunks,
  scoreChunks,
  type ConceptNote,
} from "@/features/rag/retrieve-concept";
import { validateGeneratedExplanation } from "@/features/ai-mentor/generated";

describe("note chunking", () => {
  it("splits every note into stable section chunks", () => {
    expect(CONCEPT_CHUNKS).toHaveLength(36);
    const ids = CONCEPT_CHUNKS.map((chunk) => chunk.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const conceptId of ["variables", "conditionals", "loops", "arrays", "functions", "array-iteration"]) {
      for (const section of ["overview", "body-1", "when-to-use", "example", "common-mistakes", "edge-cases"]) {
        expect(ids).toContain(`${conceptId}#${section}`);
      }
    }
  });

  it("chunks carry concept, title, heading and keywords", () => {
    const chunk = CONCEPT_CHUNKS.find((item) => item.id === "loops#common-mistakes");
    expect(chunk?.conceptId).toBe("loops");
    expect(chunk?.heading).toBe("Common mistakes");
    expect(chunk?.title).toContain("Loops");
    expect(chunk?.keywords).toContain("loop");
    expect(chunk?.text.length).toBeGreaterThan(40);
  });

  it("chunking is pure over supplied notes", () => {
    const note: ConceptNote = {
      id: "demo", title: "Demo", keywords: ["demo"], excerpt: "Short.",
      body: "First paragraph.\n\nSecond paragraph.", edgeCases: "Careful here.",
    };
    expect(chunkConceptNotes([note]).map((chunk) => chunk.id)).toEqual([
      "demo#overview", "demo#body-1", "demo#body-2", "demo#edge-cases",
    ]);
  });
});

describe("BM25 ranking", () => {
  it("ranks the section that answers the question first", () => {
    const top = retrieveConceptChunks("Why must the accumulator start before the loop?", 3);
    expect(top[0]?.chunk.noteId).toBe("array-iteration");
    expect(top[0]?.score).toBeGreaterThanOrEqual(RETRIEVAL_SCORE_THRESHOLD);
    expect(top.map(({ score }) => score)).toEqual([...top.map(({ score }) => score)].sort((a, b) => b - a));
  });

  it("a distinctive single term clears the threshold", () => {
    expect(retrieveConceptChunks("accumulator")[0]?.chunk.noteId).toBe("array-iteration");
    expect(retrieveConceptChunks("sentinel")[0]?.chunk.noteId).toBe("loops");
  });

  it("scores are deterministic across calls", () => {
    const query = "How does a while loop stop?";
    expect(scoreChunks(query)).toEqual(scoreChunks(query));
  });
});

describe("abstention", () => {
  it("returns nothing for unrelated questions", () => {
    expect(retrieveConceptChunks("How do I bake bread at home?")).toEqual([]);
    expect(retrieveConceptChunks("")).toEqual([]);
  });

  it("returns nothing for a single common word below the threshold", () => {
    expect(retrieveConceptChunks("first")).toEqual([]);
    expect(retrieveConceptChunks("value")).toEqual([]);
  });
});

describe("mission concept chunk", () => {
  it("falls back to the overview chunk when the query does not match", () => {
    const chunk = bestChunkForConcept("array-iteration", "I am stuck, what should I check first?");
    expect(chunk?.chunk.conceptId).toBe("array-iteration");
  });

  it("returns undefined for an unknown concept", () => {
    expect(bestChunkForConcept("not-a-concept", "loop")).toBeUndefined();
  });
});

describe("chunk-level grounding validation", () => {
  const retrieved = retrieveConceptChunks("What is an accumulator in a running total?", 3);

  it("accepts an explanation citing a retrieved chunk with shared content words", () => {
    const cited = retrieved[0].chunk.id;
    const result = validateGeneratedExplanation(
      { explanation: "An accumulator builds a running total as iteration visits every element in order.", sourceChunkIds: [cited] },
      retrieved,
    );
    expect(result.sourceChunkIds).toEqual([cited]);
  });

  it("rejects a citation that was never retrieved", () => {
    expect(() =>
      validateGeneratedExplanation(
        { explanation: "An accumulator builds a running total during iteration over the collection.", sourceChunkIds: ["loops#overview"] },
        retrieved,
      ),
    ).toThrow("UNGROUNDED_SOURCE_CHUNK");
  });

  it("rejects an explanation sharing too few content words with its citation", () => {
    const cited = retrieved[0].chunk.id;
    expect(() =>
      validateGeneratedExplanation(
        { explanation: "Quantum bananas orbit silently beyond purple mountains yesterday evening.", sourceChunkIds: [cited] },
        retrieved,
      ),
    ).toThrow("UNGROUNDED_EXPLANATION");
  });
});
