import { describe, expect, it } from "vitest";
import { retrieveConceptChunks, retrieveConceptNotes } from "@/features/rag/retrieve-concept";

/**
 * Fixed RAG eval set — 40 questions: 36 in-scope (six per concept,
 * including paraphrases aimed at the common-mistakes / edge-cases /
 * worked-example sections) plus 4 out-of-scope questions that must
 * retrieve nothing (honest abstention). Questions reuse vocabulary the
 * notes contain, so the eval measures retrieval, not the test author.
 *
 * Bar: at least 32/36 in-scope questions retrieve their expected note
 * top-1, and all 4 out-of-scope questions abstain. The score can only
 * be read by running the tests (`npm test`); nothing here claims one.
 */
const RAG_EVAL_SET: readonly { question: string; expectedNoteId: string }[] = [
  // Variables and values
  { question: "What does assign do to a variable?", expectedNoteId: "variables" },
  { question: "When should I use let instead of const?", expectedNoteId: "variables" },
  { question: "How do I update the value stored in a variable?", expectedNoteId: "variables" },
  { question: "What is a value and how does a variable store it?", expectedNoteId: "variables" },
  { question: "Why does my backup copy not change when score updates?", expectedNoteId: "variables" },
  { question: "What happens if I reassign a const in JavaScript?", expectedNoteId: "variables" },
  // Making decisions with conditions
  { question: "What does an if else branch do when the condition is false?", expectedNoteId: "conditionals" },
  { question: "How does a boolean condition decide which branch runs?", expectedNoteId: "conditionals" },
  { question: "What happens when the condition is true in an if statement?", expectedNoteId: "conditionals" },
  { question: "Why check true and false before choosing a branch?", expectedNoteId: "conditionals" },
  { question: "Should I test exactly zero and the boundary value?", expectedNoteId: "conditionals" },
  { question: "Why does only the first matching else if branch run?", expectedNoteId: "conditionals" },
  // Loops and iteration
  { question: "How does a for loop repeat work?", expectedNoteId: "loops" },
  { question: "What stops a while loop from running forever?", expectedNoteId: "loops" },
  { question: "What is a counter in a loop?", expectedNoteId: "loops" },
  { question: "How do I iterate over items with a loop?", expectedNoteId: "loops" },
  { question: "My loop never ends, what update step am I missing?", expectedNoteId: "loops" },
  { question: "Does range(3) visit 3 or stop before it?", expectedNoteId: "loops" },
  // Arrays and collections
  { question: "What index does a JavaScript array start at?", expectedNoteId: "arrays" },
  { question: "How do I find the length of a list?", expectedNoteId: "arrays" },
  { question: "What is an element in an array collection?", expectedNoteId: "arrays" },
  { question: "How are ordered values stored in an array?", expectedNoteId: "arrays" },
  { question: "Why is index length out of bounds for the last element?", expectedNoteId: "arrays" },
  { question: "What does an empty array length mean for the first element?", expectedNoteId: "arrays" },
  // Functions and reusable behavior
  { question: "What does return do in a function?", expectedNoteId: "functions" },
  { question: "What is the difference between a parameter and an argument?", expectedNoteId: "functions" },
  { question: "How does a function take input and send back output?", expectedNoteId: "functions" },
  { question: "What value does a function return to its caller?", expectedNoteId: "functions" },
  { question: "Why does printing instead of returning give the caller nothing?", expectedNoteId: "functions" },
  { question: "Can a local variable inside a function be used outside?", expectedNoteId: "functions" },
  // Iterating over arrays
  { question: "How do I traverse a collection and visit each element?", expectedNoteId: "array-iteration" },
  { question: "What is an accumulator in a running total?", expectedNoteId: "array-iteration" },
  { question: "How does a walk transform values with map or filter?", expectedNoteId: "array-iteration" },
  { question: "What does iterating over arrays build as a result?", expectedNoteId: "array-iteration" },
  { question: "Why must the accumulator start before the loop?", expectedNoteId: "array-iteration" },
  { question: "How do I count only elements that pass a test?", expectedNoteId: "array-iteration" },
];

const OUT_OF_SCOPE: readonly string[] = [
  "How do I sort a database table in SQL?",
  "What is photosynthesis in plants?",
  "How do I bake bread at home?",
  "How do I center a div with CSS flexbox?",
];

const RAG_EVAL_BAR = 32;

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

describe("chunk BM25 retrieval eval", () => {
  it("has 36 in-scope questions, six per concept note, plus 4 out-of-scope", () => {
    expect(RAG_EVAL_SET).toHaveLength(36);
    const perNote = new Map<string, number>();
    for (const { expectedNoteId } of RAG_EVAL_SET) perNote.set(expectedNoteId, (perNote.get(expectedNoteId) ?? 0) + 1);
    expect([...perNote.values()]).toEqual([6, 6, 6, 6, 6, 6]);
    expect(OUT_OF_SCOPE).toHaveLength(4);
  });

  it.each(RAG_EVAL_SET)("retrieves $expectedNoteId top-1 for: $question", ({ question, expectedNoteId }) => {
    expect(retrieveConceptNotes(question, 1)[0]?.note.id).toBe(expectedNoteId);
    expect(retrieveConceptChunks(question, 1)[0]?.chunk.noteId).toBe(expectedNoteId);
  });

  it(`scores at least ${RAG_EVAL_BAR}/36 top-1`, () => {
    const { correct, total, misses } = scoreRagEval();
    expect(misses, `missed questions:\n${misses.join("\n")}`).toEqual([]);
    expect(correct).toBeGreaterThanOrEqual(RAG_EVAL_BAR);
    expect(total).toBe(36);
  });

  it.each(OUT_OF_SCOPE)("abstains on out-of-scope question: %s", (question) => {
    expect(retrieveConceptChunks(question)).toEqual([]);
    expect(retrieveConceptNotes(question)).toEqual([]);
  });
});
