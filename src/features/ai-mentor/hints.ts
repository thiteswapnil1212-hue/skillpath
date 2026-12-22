import type { ConceptId, MentorHint } from "@/types/domain";
import {
  bestChunkForConcept,
  retrieveConceptChunks,
  type RetrievedChunk,
} from "@/features/rag/retrieve-concept";
import { buildGeneratedExplanation } from "./generated";

export interface MentorResponse {
  retrievedKnowledge: MentorHint[];
  heuristicSuggestion: MentorHint;
  generatedExplanation: MentorHint | null;
  generatedExplanationAvailable: boolean;
}

/**
 * Chunk retrieval with mission context: when the arena passes the current
 * mission's concept, that concept's best-matching section is guaranteed
 * the first slot, so hints stay relevant to what the learner is actually
 * practising. Only the concept id crosses this boundary — never student
 * source code. Without a mission concept, a query whose best BM25 score
 * is below the retrieval threshold retrieves nothing (honest abstention).
 */
export function retrieveForMentor(query: string, conceptId?: string): RetrievedChunk[] {
  const retrieved = retrieveConceptChunks(query, 3);
  if (!conceptId) return retrieved;
  const missionChunk = bestChunkForConcept(conceptId, query);
  if (!missionChunk) return retrieved;
  const rest = retrieved.filter(({ chunk }) => chunk.id !== missionChunk.chunk.id);
  return [missionChunk, ...rest].slice(0, 3);
}

export function buildMentorHint(query: string, conceptId?: string): MentorResponse {
  const retrieved = retrieveForMentor(query, conceptId);
  const relatedConceptIds = [...new Set(retrieved.map(({ chunk }) => chunk.conceptId))] as ConceptId[];
  if (conceptId && !relatedConceptIds.includes(conceptId as ConceptId)) {
    relatedConceptIds.push(conceptId as ConceptId);
  }

  const heuristicText = query.toLowerCase().includes("loop") || query.toLowerCase().includes("repeat")
    ? "Trace one iteration at a time. Write down the counter before the condition, then after the update."
    : query.toLowerCase().includes("array") || query.toLowerCase().includes("index")
      ? "Check the first and last valid index. Arrays start at index 0, so compare each index with the array length."
      : "Try a small input by hand, then trace each value change in order. This can reveal the first step where your expectation differs from the code.";

  return {
    retrievedKnowledge: retrieved.map(({ chunk }) => ({
      source: "retrieved-knowledge",
      title: `${chunk.title} · ${chunk.heading}`,
      text: chunk.text,
      relatedConceptIds: [chunk.conceptId as ConceptId],
      sourceChunkIds: [chunk.id],
    })),
    heuristicSuggestion: { source: "heuristic", title: "A way to investigate", text: heuristicText, relatedConceptIds },
    generatedExplanation: null,
    generatedExplanationAvailable: false,
  };
}

/**
 * Same deterministic hint as buildMentorHint, plus one best-effort grounded
 * explanation from the retrieved note sections (Gemini first, local Ollama
 * second). Generation failure of any kind — no key, unreachable provider,
 * failed grounding validation — fails closed to the heuristic answer: the
 * response still succeeds, it simply reports no generated explanation. The
 * model only receives the student question and the retrieved sections;
 * student source code is never an input here.
 */
export async function buildMentorHintWithGenerated(query: string, conceptId?: string): Promise<MentorResponse> {
  const base = buildMentorHint(query, conceptId);
  const retrieved = retrieveForMentor(query, conceptId);
  if (retrieved.length === 0) return base;
  try {
    const generated = await buildGeneratedExplanation({ query, chunks: retrieved });
    const conceptByChunkId = new Map(retrieved.map(({ chunk }) => [chunk.id, chunk.conceptId]));
    return {
      ...base,
      generatedExplanation: {
        source: "generated",
        title: "Generated explanation",
        text: generated.explanation,
        relatedConceptIds: [
          ...new Set(
            generated.sourceChunkIds
              .map((id) => conceptByChunkId.get(id))
              .filter((id): id is string => Boolean(id)),
          ),
        ] as ConceptId[],
        sourceChunkIds: generated.sourceChunkIds,
      },
      generatedExplanationAvailable: true,
    };
  } catch {
    return base;
  }
}
