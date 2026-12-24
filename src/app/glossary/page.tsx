"use client";

import { useMemo, useState } from "react";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { SectionCard } from "@/components/ui/section-card";

interface GlossaryTerm {
  term: string;
  definition: string;
  simple: string;
}

/** Plain-language glossary (F7): one honest definition + one simple line each. */
const TERMS: GlossaryTerm[] = [
  { term: "Variable", definition: "A named box that holds a value you can read and change.", simple: "Think of a labelled box holding a value." },
  { term: "Assignment", definition: "Putting a value into a variable with a single = sign.", simple: "Putting a value into the box." },
  { term: "Condition", definition: "A question that is either true or false, used to choose a path.", simple: "A yes-or-no question that picks the path." },
  { term: "Boolean", definition: "A value that is only true or false.", simple: "Only true or only false." },
  { term: "Loop", definition: "Repeating steps until a condition says stop.", simple: "The same steps again and again until told to stop." },
  { term: "Iteration", definition: "One single round of a loop.", simple: "One round of the loop." },
  { term: "Counter", definition: "A variable that counts rounds, usually changing by 1 each time.", simple: "A variable that keeps count." },
  { term: "Accumulator", definition: "A variable that builds up a result, like a running total.", simple: "Adds up step by step into a total." },
  { term: "Array / list", definition: "An ordered collection of values in one variable.", simple: "Many values in one box, in order." },
  { term: "Index", definition: "The position number of an item in a list, starting from 0.", simple: "An item's position number in a list, from 0." },
  { term: "Element", definition: "One single value inside a list.", simple: "One value inside the list." },
  { term: "Function", definition: "A named block of steps you can run again with different inputs.", simple: "A named job you can run again and again." },
  { term: "Parameter", definition: "The named input a function expects when it is defined.", simple: "The name of the input a function asks for." },
  { term: "Argument", definition: "The actual value you pass when calling a function.", simple: "The real value you give the function." },
  { term: "Return value", definition: "The result a function hands back to whoever called it.", simple: "The answer the function sends back." },
  { term: "String", definition: "Text — letters and symbols inside quotes.", simple: "Text inside quotes." },
  { term: "Integer", definition: "A whole number with no decimal part, like 3 or -7.", simple: "A whole number, no decimal part." },
  { term: "Off by one", definition: "A common bug where a loop runs one round too many or too few.", simple: "One round too many or too few — a common mistake." },
  { term: "Infinite loop", definition: "A loop whose stopping condition never becomes true.", simple: "A loop that never stops." },
  { term: "Syntax error", definition: "The code breaks the language's grammar, so it cannot run at all.", simple: "Written wrong, so the code cannot run at all." },
  { term: "Runtime error", definition: "The code starts running, then fails partway, like dividing by zero.", simple: "The code ran, then got stuck in the middle." },
  { term: "Edge case", definition: "An unusual input — empty, zero, negative — where code often breaks.", simple: "An unusual input where code often breaks." },
  { term: "Hidden test", definition: "A check the arena runs on your code without showing the input.", simple: "A secret test — you cannot see the input." },
  { term: "Mastery estimate", definition: "SkillPath's guess of how well you know a concept — an estimate, not exam marks.", simple: "A guess of how well you know it, not marks." },
];

export default function GlossaryPage() {
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return TERMS;
    return TERMS.filter((item) =>
      item.term.toLowerCase().includes(needle)
      || item.definition.toLowerCase().includes(needle)
      || item.simple.toLowerCase().includes(needle));
  }, [query]);

  return (
    <PageLayout>
      <PageIntro
        eyebrow="Glossary"
        title="Words, in plain language."
        description={`${TERMS.length} programming words used across SkillPath — one simple definition and one easy line each.`}
      />
      <SectionCard>
        <label className="block text-xs font-bold text-ink" htmlFor="glossary-search">Search a word</label>
        <input
          id="glossary-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Try loop, index, return…"
          className="mt-2 w-full rounded-xl border border-[var(--line)] bg-[var(--panel-raised)] px-4 py-3 text-sm text-ink outline-none transition focus:border-brand/60"
        />
        {visible.length === 0 ? (
          <p className="mt-5 text-sm leading-6 text-muted">
            No word matches “{query}” yet. Try a shorter search, or clear it to see all {TERMS.length} words.
          </p>
        ) : (
          <dl className="mt-5 grid gap-3 sm:grid-cols-2">
            {visible.map((item) => (
              <div key={item.term} className="rounded-xl border border-[var(--line)] bg-[var(--panel-raised)] px-4 py-3">
                <dt className="text-sm font-bold text-ink">{item.term}</dt>
                <dd className="mt-1 text-sm leading-6 text-muted">{item.definition}</dd>
                <dd className="mt-1 text-xs leading-5 text-brand">{item.simple}</dd>
              </div>
            ))}
          </dl>
        )}
      </SectionCard>
    </PageLayout>
  );
}
