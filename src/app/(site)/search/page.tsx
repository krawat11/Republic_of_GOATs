import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { PollGrid } from "@/components/poll/PollCard";
import { SearchForm } from "@/components/site/SearchForm";
import { band, button, display1, wrap } from "@/components/ui/styles";
import { cx } from "@/components/cx";
import { engine } from "@/server";

export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className={cx(band, "py-[clamp(20px,4vw,56px)]")}>
      <div className={wrap}>
        <h1 className={cx(display1, "mb-5")}>Search the Republic</h1>
        <Suspense fallback={<SearchForm />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Results({ searchParams }: Pick<PageProps<"/search">, "searchParams">) {
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 100);
  const results = q ? await engine.search(q) : null;

  return (
    <>
      <SearchForm defaultValue={q} autoFocus={!q} />
      {!results && <p className="mt-6 text-soft">Search questions, answers (&ldquo;messi&rdquo; finds every poll Messi is on the board of) and states.</p>}
      {results && (
        <div className="mt-8 grid gap-8">
          {results.categories.length > 0 && (
            <section aria-label="States">
              <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted uppercase">States</h2>
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {results.categories.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/${c.slug}`} className="inline-block rounded-full bg-lilac px-4 py-2 font-semibold hover:underline">
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {results.polls.length > 0 && (
            <section aria-label="Polls">
              <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted uppercase">
                {results.polls.length} {results.polls.length === 1 ? "poll" : "polls"} for &ldquo;{results.query}&rdquo;
              </h2>
              <PollGrid polls={results.polls} />
            </section>
          )}
          {!results.polls.length && !results.categories.length && (
            <section className="rounded-panel bg-olive p-[clamp(22px,4vw,48px)]">
              <p className="m-0 font-display text-[clamp(28px,3vw,40px)] leading-[1.05]">Nobody has asked that yet.</p>
              {results.askSuggestion ? (
                <>
                  <p className="mt-3 mb-5 text-soft">Table it as a motion:</p>
                  <p className="mb-5 font-display text-[clamp(24px,2.6vw,32px)] leading-[1.1]">{results.askSuggestion.question}</p>
                  <Link
                    href={`/ask?template=${results.askSuggestion.templateKey}&${results.askSuggestion.slotValues.map((v) => `slot=${encodeURIComponent(v)}`).join("&")}`}
                    className={button("ink")}
                  >
                    Ask this question
                  </Link>
                </>
              ) : (
                <p className="mt-3 mb-0 text-soft">Try another word, or browse the states.</p>
              )}
            </section>
          )}
        </div>
      )}
    </>
  );
}
