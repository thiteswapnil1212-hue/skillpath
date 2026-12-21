import { describe, expect, it } from "vitest";
import { retrieveConceptNotes } from "@/features/rag/retrieve-concept";

/**
 * Fixed RAG eval set — 24 questions drawn ONLY from the words in
 * `src/data/concepts/notes.json` (titles, keywords, excerpts). No new
 * content is invented here: every question reuses vocabulary the notes
 * already contain, so the eval measures retrieval, not the test author.
 *
 * Bar: at least 20/24 questions must retrieve their expected note top-1.
 * If this bar is missed, keyword retrieval is not good enough yet — that is
 * the signal to consider embeddings. If it clears the bar, embeddings would
 * be spend without evidence. The score can only be read by running the
 * tests (`npm test`); nothing in this file claims a score.
 */
const RAG_EVAL_SET: readonly { question: string; expectedNoteId: string }[] = [
  // Variables and values
  { question: "What does assign do to a variable?", expectedNoteId: "variables" },
  { question: "When should I use let instead of const?", expectedNoteId: "variables" },
  { question: "How do I update the value stored in a variable?", expectedNoteId: "variables" },
  { question: "What is a value and how does a variable store it?", expectedNoteId: "variables" },
  // Making decisions with conditions
  { question: "What does an if else branch do when the condition is false?", expectedNoteId: "conditionals" },
  { question: "How does a boolean condition decide which branch runs?", expectedNoteId: "conditionals" },
  { question: "What happens when the condition is true in an if statement?", expectedNoteId: "conditionals" },
  { question: "Why check true and false before choosing a branch?", expectedNoteId: "conditionals" },
  // Loops and iteration
  { question: "How does a for loop repeat work?", expectedNoteId: "loops" },
  { question: "What stops a while loop from running forever?", expectedNoteId: "loops" },
  { question: "What is a counter in a loop?", expectedNoteId: "loops" },
  { question: "How do I iterate over items with a loop?", expectedNoteId: "loops" },
  // Arrays and collections
  { question: "What index does a JavaScript array start at?", expectedNoteId: "arrays" },
  { question: "How do I find the length of a list?", expectedNoteId: "arrays" },
  { question: "What is an element in an array collection?", expectedNoteId: "arrays" },
  { question: "How are ordered values stored in an array?", expectedNoteId: "arrays" },
  // Functions and reusable behavior
  { question: "What does return do in a function?", expectedNoteId: "functions" },
  { question: "What is the difference between a parameter and an argument?", expectedNoteId: "functions" },
  { question: "How does a function take input and send back output?", expectedNoteId: "functions" },
  { question: "What value does a function return to its caller?", expectedNoteId: "functions" },
  // Iterating over arrays
  { question: "How do I traverse a collection and visit each element?", expectedNoteId: "array-iteration" },
  { question: "What is an accumulator in a running total?", expectedNoteId: "array-iteration" },
  { question: "How does a walk transform values with map or filter?", expectedNoteId: "array-iteration" },
  { question: "What does iterating over arrays build as a result?", expectedNoteId: "array-iteration" },
];

const RAG_EVAL_BAR = 20;

export function scoreRagEval(): { correct: number; total: number; misses: string[] } {
  const misses: string[] = [];
  let correct = 0;
  for (const { question, expectedNoteId } of RAG_EVAL_SET) {
    const top = retrieveConceptNotes(question, 1)[0];
    if (top?.note.id === expectedNoteId) {
      correct += 1;
    } else {
      misses.push(`${question} (expected ${expectedNoteId}, got ${top?.note.id ?? "none"})`);
    }
  }
  return { correct, total: RAG_EVAL_SET.length, misses };
}

describe("keyword retrieval eval", () => {
  it("has 24 questions, four per concept note", () => {
    expect(RAG_EVAL_SET).toHaveLength(24);
    const perNote = new Map<string, number>();
    for (const { expectedNoteId } of RAG_EVAL_SET) perNote.set(expectedNoteId, (perNote.get(expectedNoteId) ?? 0) + 1);
    expect([...perNote.values()]).toEqual([4, 4, 4, 4, 4, 4]);
  });

  it.each(RAG_EVAL_SET)("retrieves $expectedNoteId top-1 for: $question", ({ question, expectedNoteId }) => {
    expect(retrieveConceptNotes(question, 1)[0]?.note.id).toBe(expectedNoteId);
  });

  it(`scores at least ${RAG_EVAL_BAR}/24 top-1`, () => {
    const { correct, total, misses } = scoreRagEval();
    expect(misses, `missed questions:\n${misses.join("\n")}`).toEqual([]);
    expect(correct).toBeGreaterThanOrEqual(RAG_EVAL_BAR);
    expect(total).toBe(24);
  });
});
