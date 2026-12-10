import { z } from "zod";
import { generateGeminiJson } from "@/lib/ai/gemini";
import { generateOllamaJson } from "@/lib/ai/ollama";
import { generateWithFallback } from "@/features/teacher-portal/generation-provider";
import type { RetrievedNote } from "@/features/rag/retrieve-concept";

/**
 * Grounded mentor explanations.
 *
 * The model only ever sees the student question plus the concept notes the
 * existing keyword retrieval already picked. Student source code is NEVER
 * passed in here — this module has no code input at all — so no submitted
 * code can reach any external API through the mentor. When Gemini is
 * unavailable, misconfigured, or its output fails grounding validation,
 * generation falls back to local Ollama, and then to the deterministic
 * heuristic mentor (the caller handles that last step). Nothing is invented:
 * an answer that cannot be traced to the retrieved notes is rejected.
 */

export const MENTOR_ABSTENTION = "The notes do not cover this question yet.";

export interface GeneratedExplanation {
  explanation: string;
  sourceNoteIds: string[];
  provider: "gemini" | "ollama";
}

const generatedExplanationSchema = z.object({
  explanation: z.string().min(20).max(2000),
  sourceNoteIds: z.array(z.string().min(1)).min(1).max(2),
}).strict();

const generatedResponseSchema: Record<string, unknown> = {
  type: "object",
  properties: {
    explanation: { type: "string" },
    sourceNoteIds: { type: "array", items: { type: "string" } },
  },
  required: ["explanation", "sourceNoteIds"],
};

const STOPWORDS = new Set([
  "about", "after", "again", "another", "because", "before", "being", "between",
  "should", "through", "under", "using", "value", "values", "which", "while", "would",
]);

function contentWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z0-9-]*/g) ?? [])
    .filter((word) => word.length >= 5 && !STOPWORDS.has(word));
}

/**
 * Grounding validation (pure, unit-testable). Rejects output that is not
 * shaped correctly, cites a note that was never retrieved, or shares fewer
 * than two content words with the notes it cites — the last check is a
 * sanity net against answers invented from outside knowledge, not a proof
 * of correctness. The honest abstention sentence passes as-is.
 */
export function validateGeneratedExplanation(
  output: unknown,
  notes: readonly RetrievedNote[],
): { explanation: string; sourceNoteIds: string[] } {
  const parsed = generatedExplanationSchema.safeParse(output);
  if (!parsed.success) throw new Error("INVALID_GENERATED_EXPLANATION");
  const { explanation, sourceNoteIds } = parsed.data;
  const noteById = new Map(notes.map((item) => [item.note.id, item.note]));
  if (sourceNoteIds.some((id) => !noteById.has(id))) throw new Error("UNGROUNDED_SOURCE_NOTE");
  if (explanation.trim() === MENTOR_ABSTENTION) return { explanation, sourceNoteIds };
  const citedText = sourceNoteIds
    .map((id) => {
      const note = noteById.get(id);
      return note ? `${note.title} ${note.excerpt} ${note.body}` : "";
    })
    .join(" ");
  const citedWords = new Set(contentWords(citedText));
  const shared = new Set(contentWords(explanation).filter((word) => citedWords.has(word)));
  if (shared.size < 2) throw new Error("UNGROUNDED_EXPLANATION");
  return { explanation, sourceNoteIds };
}

function buildMentorPrompt(query: string, notes: readonly RetrievedNote[]): string {
  const sources = notes
    .map(({ note }) => `[${note.id} | ${note.title}]\n${note.excerpt}\n${note.body}`)
    .join("\n\n");
  return [
    "You explain programming concepts to a beginner student.",
    "Use ONLY the concept notes below. Do not use outside knowledge.",
    `If the notes do not answer the question, reply with exactly this explanation and cite the closest note: "${MENTOR_ABSTENTION}"`,
    "Keep the explanation to 2-4 short sentences, in plain language.",
    "Return JSON with explanation and sourceNoteIds (the ids of the notes you used, at most 2).",
    "",
    `Student question: ${query}`,
    "",
    "Concept notes:",
    sources,
  ].join("\n");
}

/**
 * Try Gemini first (one validation retry), then local Ollama. Throws when
 * there are no retrieved notes or when every provider fails or fails
 * grounding validation — the caller must fall back to the heuristic mentor.
 */
export async function buildGeneratedExplanation(input: {
  query: string;
  notes: readonly RetrievedNote[];
}): Promise<GeneratedExplanation> {
  const { query, notes } = input;
  if (notes.length === 0) throw new Error("NO_RETRIEVED_NOTES");
  const prompt = buildMentorPrompt(query, notes);
  const validate = (output: unknown) => validateGeneratedExplanation(output, notes);
  const { provider, result } = await generateWithFallback(
    [
      {
        provider: "gemini",
        validationRetries: 1,
        generate: () => generateGeminiJson(prompt, generatedResponseSchema, { maxOutputTokens: 1024 }),
      },
      {
        provider: "ollama",
        generate: () => generateOllamaJson(prompt, generatedResponseSchema),
      },
    ],
    validate,
  );
  return { ...result, provider };
}
