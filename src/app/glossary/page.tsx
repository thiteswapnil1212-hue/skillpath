"use client";

import { useMemo, useState } from "react";
import { PageIntro, PageLayout } from "@/components/layout/page-layout";
import { SectionCard } from "@/components/ui/section-card";

interface GlossaryTerm {
  term: string;
  definition: string;
  hinglish: string;
}

/** Plain-language glossary (F7): one honest definition + one Hinglish line each. */
const TERMS: GlossaryTerm[] = [
  { term: "Variable", definition: "A named box that holds a value you can read and change.", hinglish: "Naam wala dabba, jisme value rakhi hai." },
  { term: "Assignment", definition: "Putting a value into a variable with a single = sign.", hinglish: "Dabbe me value daalna." },
  { term: "Condition", definition: "A question that is either true or false, used to choose a path.", hinglish: "Haan ya na wala sawal, raasta chunne ke liye." },
  { term: "Boolean", definition: "A value that is only true or false.", hinglish: "Sirf sahi ya galat." },
  { term: "Loop", definition: "Repeating steps until a condition says stop.", hinglish: "Wahi kaam baar-baar, jab tak rukne ko na kaha jaye." },
  { term: "Iteration", definition: "One single round of a loop.", hinglish: "Loop ka ek chakkar." },
  { term: "Counter", definition: "A variable that counts rounds, usually changing by 1 each time.", hinglish: "Ginti rakhne wala variable." },
  { term: "Accumulator", definition: "A variable that builds up a result, like a running total.", hinglish: "Jod-jod ke total banane wala." },
  { term: "Array / list", definition: "An ordered collection of values in one variable.", hinglish: "Ek dabbe me kai values, line se lagi hui." },
  { term: "Index", definition: "The position number of an item in a list, starting from 0.", hinglish: "List me item ka number, 0 se shuru." },
  { term: "Element", definition: "One single value inside a list.", hinglish: "List ke andar ki ek value." },
  { term: "Function", definition: "A named block of steps you can run again with different inputs.", hinglish: "Naam wala kaam, baar-baar chala sakte ho." },
  { term: "Parameter", definition: "The named input a function expects when it is defined.", hinglish: "Function jo input mangta hai, uska naam." },
  { term: "Argument", definition: "The actual value you pass when calling a function.", hinglish: "Function ko asal me di gayi value." },
  { term: "Return value", definition: "The result a function hands back to whoever called it.", hinglish: "Function jo jawab wapas deta hai." },
  { term: "String", definition: "Text — letters and symbols inside quotes.", hinglish: "Quotes ke andar wala text." },
  { term: "Integer", definition: "A whole number with no decimal part, like 3 or -7.", hinglish: "Poora number, dashamlav nahi." },
  { term: "Off by one", definition: "A common bug where a loop runs one round too many or too few.", hinglish: "Ek chakkar zyada ya kam — aam galti." },
  { term: "Infinite loop", definition: "A loop whose stopping condition never becomes true.", hinglish: "Loop jo kabhi rukta hi nahi." },
  { term: "Syntax error", definition: "The code breaks the language's grammar, so it cannot run at all.", hinglish: "Likha hi galat hai, code chalega hi nahi." },
  { term: "Runtime error", definition: "The code starts running, then fails partway, like dividing by zero.", hinglish: "Code chala, beech me atak gaya." },
  { term: "Edge case", definition: "An unusual input — empty, zero, negative — where code often breaks.", hinglish: "Ajeeb input — khali, zero, negative — jahan code tootta hai." },
  { term: "Hidden test", definition: "A check the arena runs on your code without showing the input.", hinglish: "Chhupa hua test, input dikhai nahi deta." },
  { term: "Mastery estimate", definition: "SkillPath's guess of how well you know a concept — an estimate, not exam marks.", hinglish: "Andaza hai ki concept kitna aata hai, marks nahi." },
];

export default function GlossaryPage() {
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return TERMS;
    return TERMS.filter((item) =>
      item.term.toLowerCase().includes(needle)
      || item.definition.toLowerCase().includes(needle)
      || item.hinglish.toLowerCase().includes(needle));
  }, [query]);

  return (
    <PageLayout>
      <PageIntro
        eyebrow="Glossary"
        title="Words, in plain language."
        description={`${TERMS.length} programming words used across SkillPath — one simple definition and one Hinglish line each.`}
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
                <dd className="mt-1 text-xs leading-5 text-brand">{item.hinglish}</dd>
              </div>
            ))}
          </dl>
        )}
      </SectionCard>
    </PageLayout>
  );
}
