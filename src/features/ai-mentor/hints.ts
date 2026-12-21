import type { MentorHint } from "@/types/domain";
import { retrieveConceptNotes, getConceptNote, type RetrievedNote } from "@/features/rag/retrieve-concept";
import { buildGeneratedExplanation } from "./generated";

export interface MentorResponse {
  retrievedKnowledge: MentorHint[];
  heuristicSuggestion: MentorHint;
  generatedExplanation: MentorHint | null;
  generatedExplanationAvailable: boolean;
}

/**
 * Retrieval with mission context: when the arena passes the current
 * mission's concept, that concept's note is guaranteed a slot (first),
 * so hints stay relevant to what the learner is actually practising.
 * Only the concept id crosses this boundary — never student source code.
 */
export function retrieveForMentor(query: string, conceptId?: string): RetrievedNote[] {
  const retrieved = retrieveConceptNotes(query, 2);
  if (!conceptId) return retrieved;
  const missionNote = getConceptNote(conceptId);
  if (!missionNote) return retrieved;
  const rest = retrieved.filter(({ note }) => note.id !== conceptId);
  return [{ note: missionNote, score: Number.MAX_SAFE_INTEGER }, ...rest].slice(0, 2);
}

export function buildMentorHint(query: string, conceptId?: string): MentorResponse {
  const retrieved = retrieveForMentor(query, conceptId);
  const relatedConceptIds = retrieved.map(({ note }) => note.id);
  if (conceptId && !relatedConceptIds.includes(conceptId)) relatedConceptIds.push(conceptId);

  const heuristicText = query.toLowerCase().includes("loop") || query.toLowerCase().includes("repeat")
    ? "Trace one iteration at a time. Write down the counter before the condition, then after the update."
    : query.toLowerCase().includes("array") || query.toLowerCase().includes("index")
      ? "Check the first and last valid index. Arrays start at index 0, so compare each index with the array length."
      : "Try a small input by hand, then trace each value change in order. This can reveal the first step where your expectation differs from the code.";

  return {
    retrievedKnowledge: retrieved.map(({ note }) => ({ source: "retrieved-knowledge", title: note.title, text: note.excerpt, relatedConceptIds: [note.id] })),
    heuristicSuggestion: { source: "heuristic", title: "A way to investigate", text: heuristicText, relatedConceptIds },
    generatedExplanation: null,
    generatedExplanationAvailable: false,
  };
}

/**
 * Same deterministic hint as buildMentorHint, plus one best-effort grounded
 * explanation from the retrieved notes (Gemini first, local Ollama second).
 * Generation failure of any kind — no key, unreachable provider, failed
 * grounding validation — fails closed to the heuristic answer: the response
 * still succeeds, it simply reports no generated explanation. The model
 * only receives the student question and the retrieved notes; student
 * source code is never an input here.
 */
export async function buildMentorHintWithGenerated(query: string, conceptId?: string): Promise<MentorResponse> {
  const base = buildMentorHint(query, conceptId);
  const retrieved = retrieveForMentor(query, conceptId);
  if (retrieved.length === 0) return base;
  try {
    const generated = await buildGeneratedExplanation({ query, notes: retrieved });
    return {
      ...base,
      generatedExplanation: {
        source: "generated",
        title: "Generated explanation",
        text: generated.explanation,
        relatedConceptIds: generated.sourceNoteIds,
      },
      generatedExplanationAvailable: true,
    };
  } catch {
    return base;
  }
}
