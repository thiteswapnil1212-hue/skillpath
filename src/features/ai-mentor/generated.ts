import { z } from "zod";
import { generateGeminiJson } from "@/lib/ai/gemini";
import { generateOllamaJson } from "@/lib/ai/ollama";
import { generateWithFallback } from "@/features/teacher-portal/generation-provider";
import type { RetrievedChunk } from "@/features/rag/retrieve-concept";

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
  sourceChunkIds: string[];
  provider: "gemini" | "ollama";
}

const generatedExplanationSchema = z.object({
  explanation: z.string().min(20).max(2000),
  sourceChunkIds: z.array(z.string().min(1)).min(1).max(3),
}).strict();

const generatedResponseSchema: Record<string, unknown> = {
  type: "object",
  properties: {
    explanation: { type: "string" },
    sourceChunkIds: { type: "array", items: { type: "string" } },
  },
  required: ["explanation", "sourceChunkIds"],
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
 * shaped correctly, cites a section that was never retrieved, or shares fewer
 * than two content words with the sections it cites — the last check is a
 * sanity net against answers invented from outside knowledge, not a proof
 * of correctness. The honest abstention sentence passes as-is.
 */
export function validateGeneratedExplanation(
  output: unknown,
  chunks: readonly RetrievedChunk[],
): { explanation: string; sourceChunkIds: string[] } {
  const parsed = generatedExplanationSchema.safeParse(output);
  if (!parsed.success) throw new Error("INVALID_GENERATED_EXPLANATION");
  const { explanation, sourceChunkIds } = parsed.data;
  const chunkById = new Map(chunks.map((item) => [item.chunk.id, item.chunk]));
  if (sourceChunkIds.some((id) => !chunkById.has(id))) throw new Error("UNGROUNDED_SOURCE_CHUNK");
  if (explanation.trim() === MENTOR_ABSTENTION) return { explanation, sourceChunkIds };
  const citedText = sourceChunkIds
    .map((id) => {
      const chunk = chunkById.get(id);
      return chunk ? `${chunk.title} ${chunk.heading} ${chunk.text}` : "";
    })
    .join(" ");
  const citedWords = new Set(contentWords(citedText));
  const shared = new Set(contentWords(explanation).filter((word) => citedWords.has(word)));
  if (shared.size < 2) throw new Error("UNGROUNDED_EXPLANATION");
  return { explanation, sourceChunkIds };
}

function buildMentorPrompt(query: string, chunks: readonly RetrievedChunk[]): string {
  const sources = chunks
    .map(({ chunk }) => `[${chunk.id} | ${chunk.title} — ${chunk.heading}]\n${chunk.text}`)
    .join("\n\n");
  return [
    "You explain programming concepts to a beginner student.",
    "Use ONLY the concept notes below. Do not use outside knowledge.",
    `If the notes do not answer the question, reply with exactly this explanation and cite the closest section: "${MENTOR_ABSTENTION}"`,
    "Keep the explanation to 2-4 short sentences, in plain language.",
    "Return JSON with explanation and sourceChunkIds (the section ids you used, at most 3).",
    "",
    `Student question: ${query}`,
    "",
    "Concept note sections:",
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
  chunks: readonly RetrievedChunk[];
}): Promise<GeneratedExplanation> {
  const { query, chunks } = input;
  if (chunks.length === 0) throw new Error("NO_RETRIEVED_CHUNKS");
  const prompt = buildMentorPrompt(query, chunks);
  const validate = (output: unknown) => validateGeneratedExplanation(output, chunks);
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
