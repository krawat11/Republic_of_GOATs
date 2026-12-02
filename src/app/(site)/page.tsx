/**
 * TEMPORARY foundation page (Lead). Interface replaces it with the real landing page from the
 * Almanac render. It proves the Gate A wiring: tokens and fonts load, pages read the engine
 * contract (fixtures for now), and Google sign-in works on a Vercel preview.
 */
import { Suspense } from "react";
import Link from "next/link";
import { engine, dataSource } from "@/server";
import { getViewer } from "@/lib/auth";
import { signOut } from "@/lib/auth-actions";
import { tagline } from "@/copy";

export default async function FoundationPage() {
  const rows = await engine.getLandingRows(null);
  const cards = [...rows.daily, ...rows.neckAndNeck].slice(0, 4);

  return (
    <main className="mx-auto max-w-[1240px] px-[max(5vw,16px)] py-10">
      <header className="flex flex-wrap items-center gap-4">
        <span className="flex items-center gap-2 font-display text-[26px] leading-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/goat.svg" alt="" width={34} height={34} />
          Republic of GOATs
        </span>
        <div className="ml-auto">
          <Suspense fallback={<span className="text-muted text-sm">…</span>}>
            <SignInState />
          </Suspense>
        </div>
      </header>

      <h1 className="mt-14 mb-4 font-display text-[clamp(50px,7.4vw,112px)] leading-[.95] tracking-[-0.025em]">
        {tagline}
      </h1>
      <p className="max-w-[32em] text-soft">
        Foundation build. Data source: <b>{dataSource}</b>. The landing page, poll page and passport arrive in the
        next phase.
      </p>

      <section className="mt-10 grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-4">
        {cards.map((card) => (
          <article key={card.slug} className="flex flex-col gap-3 rounded-card border border-line bg-paper p-[22px]">
            <div className="flex justify-between text-sm text-muted">
              <span>{card.category.name}</span>
              <span className="num">{card.voters.toLocaleString("en-GB")} voters</span>
            </div>
            <h2 className="font-display text-[26px] leading-[1.08]">{card.question}</h2>
            <ol className="grid gap-2 text-[15px]">
              {card.top.map((row) => (
                <li key={row.answerId} className="flex justify-between gap-3">
                  <span>{row.name}</span>
                  <span className="num">{Math.round(row.share * 100)}%</span>
                </li>
              ))}
            </ol>
          </article>
        ))}
      </section>
    </main>
  );
}

async function SignInState() {
  const viewer = await getViewer();
  if (!viewer) {
    return (
      <Link href="/auth/sign-in" className="rounded-button border-[1.5px] border-ink bg-lilac px-[18px] py-[10px] font-semibold">
        Register to vote
      </Link>
    );
  }
  return (
    <form action={signOut} className="flex items-center gap-3">
      <span className="text-sm">
        Voter <span className="num">#{viewer.voterNumber.toLocaleString("en-GB")}</span> · @{viewer.username}
      </span>
      <button className="rounded-button border-[1.5px] border-ink px-3 py-1 text-sm font-semibold">Sign out</button>
    </form>
  );
}
