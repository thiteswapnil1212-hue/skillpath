import notes from "@/data/concepts/notes.json";

export interface ConceptNote {
  id: string;
  title: string;
  keywords: string[];
  excerpt: string;
  body: string;
  whenToUse?: string;
  example?: string;
  commonMistakes?: string;
  edgeCases?: string;
}

export interface RetrievedNote {
  note: ConceptNote;
  score: number;
}

/**
 * One retrievable piece of a concept note. Chunk ids are stable
 * (`<noteId>#<section>`) so mentor citations can name the exact section
 * an answer came from, not just the whole note.
 */
export interface NoteChunk {
  id: string;
  noteId: string;
  conceptId: string;
  title: string;
  heading: string;
  keywords: string[];
  text: string;
}

export interface RetrievedChunk {
  chunk: NoteChunk;
  score: number;
}

const NOTES: readonly ConceptNote[] = notes;

const SECTION_FIELDS: readonly { key: "whenToUse" | "example" | "commonMistakes" | "edgeCases"; slug: string; heading: string }[] = [
  { key: "whenToUse", slug: "when-to-use", heading: "When to use it" },
  { key: "example", slug: "example", heading: "Worked example" },
  { key: "commonMistakes", slug: "common-mistakes", heading: "Common mistakes" },
  { key: "edgeCases", slug: "edge-cases", heading: "Edge cases" },
];

/** Split every note into section-level chunks (pure, deterministic). */
export function chunkConceptNotes(source: readonly ConceptNote[] = NOTES): NoteChunk[] {
  const chunks: NoteChunk[] = [];
  for (const note of source) {
    const base = { noteId: note.id, conceptId: note.id, title: note.title, keywords: note.keywords };
    chunks.push({ ...base, id: `${note.id}#overview`, heading: "Overview", text: note.excerpt });
    note.body
      .split(/\n{2,}/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
      .forEach((paragraph, index) => {
        chunks.push({ ...base, id: `${note.id}#body-${index + 1}`, heading: "Explanation", text: paragraph });
      });
    for (const section of SECTION_FIELDS) {
      const text = note[section.key];
      if (typeof text === "string" && text.trim()) {
        chunks.push({ ...base, id: `${note.id}#${section.slug}`, heading: section.heading, text: text.trim() });
      }
    }
  }
  return chunks;
}

export const CONCEPT_CHUNKS: readonly NoteChunk[] = chunkConceptNotes();

const STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "do", "does", "did", "how", "what",
  "why", "when", "where", "which", "who", "i", "you", "it", "its", "in", "on", "of",
  "to", "for", "with", "and", "or", "my", "me", "can", "should", "would", "this",
  "that", "there", "then", "than", "into", "from", "by", "at", "as", "be", "if",
]);

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z0-9-]*/g) ?? []).filter((word) => !STOPWORDS.has(word));
}

/**
 * Field-weighted document for one chunk: title and keywords count most,
 * the section heading next, then the chunk text itself. Repeating tokens
 * is how the boost enters BM25 term frequency.
 */
function chunkDocument(chunk: NoteChunk): string[] {
  const title = tokenize(chunk.title);
  const keywords = chunk.keywords.flatMap((word) => tokenize(word));
  const heading = tokenize(chunk.heading);
  const text = tokenize(chunk.text);
  return [
    ...title, ...title, ...title,
    ...keywords, ...keywords, ...keywords,
    ...heading, ...heading,
    ...text,
  ];
}

interface Bm25Index {
  documents: string[][];
  documentFrequency: Map<string, number>;
  averageLength: number;
}

function buildIndex(chunks: readonly NoteChunk[]): Bm25Index {
  const documents = chunks.map(chunkDocument);
  const documentFrequency = new Map<string, number>();
  for (const document of documents) {
    for (const term of new Set(document)) {
      documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
    }
  }
  const totalLength = documents.reduce((sum, document) => sum + document.length, 0);
  return {
    documents,
    documentFrequency,
    averageLength: documents.length ? totalLength / documents.length : 0,
  };
}

const INDEX = buildIndex(CONCEPT_CHUNKS);

/**
 * Below this BM25 score the match is too weak to cite: retrieval returns
 * nothing and the mentor abstains instead of dressing up an unrelated
 * chunk as an answer. Calibrated so single common-word overlaps (a stray
 * "value" or "first") stay under the bar while one distinctive term
 * (accumulator, sentinel, bounds) or two ordinary terms clear it.
 */
export const RETRIEVAL_SCORE_THRESHOLD = 2.0;

const BM25_K1 = 1.2;
const BM25_B = 0.75;

/** Pure BM25 scoring of every chunk against the query (no threshold). */
export function scoreChunks(
  query: string,
  chunks: readonly NoteChunk[] = CONCEPT_CHUNKS,
): RetrievedChunk[] {
  const queryTerms = [...new Set(tokenize(query))];
  if (!queryTerms.length || !chunks.length) return [];
  const index = chunks === CONCEPT_CHUNKS ? INDEX : buildIndex(chunks);
  const total = chunks.length;

  return chunks
    .map((chunk, position) => {
      const document = index.documents[position];
      const frequencies = new Map<string, number>();
      for (const term of document) frequencies.set(term, (frequencies.get(term) ?? 0) + 1);
      let score = 0;
      for (const term of queryTerms) {
        const frequency = frequencies.get(term) ?? 0;
        if (!frequency) continue;
        const containing = index.documentFrequency.get(term) ?? 0;
        const idf = Math.log(1 + (total - containing + 0.5) / (containing + 0.5));
        const lengthNorm = 1 - BM25_B + BM25_B * (document.length / (index.averageLength || 1));
        score += idf * ((frequency * (BM25_K1 + 1)) / (frequency + BM25_K1 * lengthNorm));
      }
      return { chunk, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id));
}

/**
 * BM25 retrieval over note chunks. Returns [] when nothing clears the
 * abstention threshold — callers must treat that as "notes do not cover
 * this", never as a licence to invent an answer.
 */
export function retrieveConceptChunks(query: string, limit = 3): RetrievedChunk[] {
  const scored = scoreChunks(query);
  if (!scored.length || scored[0].score < RETRIEVAL_SCORE_THRESHOLD) return [];
  return scored.slice(0, Math.max(0, limit));
}

/** Best chunk of one concept for a query, or its overview chunk. */
export function bestChunkForConcept(conceptId: string, query: string): RetrievedChunk | undefined {
  const scored = scoreChunks(query).find(({ chunk }) => chunk.conceptId === conceptId);
  if (scored) return scored;
  const overview = CONCEPT_CHUNKS.find((chunk) => chunk.id === `${conceptId}#overview`);
  return overview ? { chunk: overview, score: 0 } : undefined;
}

/**
 * Note-level view kept for existing callers: the best chunk per note,
 * ranked by that chunk's BM25 score, same abstention threshold.
 */
export function retrieveConceptNotes(query: string, limit = 2): RetrievedNote[] {
  const seen = new Set<string>();
  const results: RetrievedNote[] = [];
  for (const { chunk, score } of retrieveConceptChunks(query, CONCEPT_CHUNKS.length)) {
    if (seen.has(chunk.noteId)) continue;
    seen.add(chunk.noteId);
    const note = NOTES.find((item) => item.id === chunk.noteId);
    if (note) results.push({ note, score });
    if (results.length >= Math.max(0, limit)) break;
  }
  return results;
}

/** Direct lookup by concept id (used for mission-aware mentor context). */
export function getConceptNote(conceptId: string): ConceptNote | undefined {
  return NOTES.find((note) => note.id === conceptId);
}
