import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Board } from "@/components/poll/Board";
import { RankHistory } from "@/components/poll/RankHistory";
import { VoteBox } from "@/components/poll/VoteBox";
import { ArgumentFeed } from "@/components/poll/ArgumentFeed";
import { ShareButton } from "@/components/poll/ShareButton";
import { Kicker } from "@/components/ui/Bits";
import { band, display1, wrap } from "@/components/ui/styles";
import { count, date, plural } from "@/components/format";
import { cx } from "@/components/cx";
import { engine } from "@/server";
import { JsonLd, pollJsonLd, pollMetadata } from "@/server/seo";
import { getAllCards, getNav, getPoll } from "../../_lib/data";

/**
 * Build only 20 landmark (star) polls ahead of time; every other poll renders on its first visit
 * and is then cached like the rest. Building all of them hits the database once per poll from
 * Vercel's build machines, which timed out at 160 polls and would only get slower as polls grow.
 */
export async function generateStaticParams() {
  const cards = (await getAllCards()).filter((c) => c.tier === "star").slice(0, 20);
  return cards.map((c) => {
    const [, category, poll] = c.path.split("/");
    return { category, poll };
  });
}

export async function generateMetadata({ params }: PageProps<"/[category]/[poll]">): Promise<Metadata> {
  const { poll } = await params;
  const data = await getPoll(poll);
  if (!data) return {};
  return pollMetadata(data.view);
}

export default async function PollPage({ params }: PageProps<"/[category]/[poll]">) {
  const { category, poll } = await params;
  const data = await getPoll(poll);
  if (!data) {
    const moved = await engine.resolveSlug(poll);
    if (moved) permanentRedirect(moved.path);
    notFound();
  }
  const { view, history, args } = data;
  if (view.path !== `/${category}/${poll}`) permanentRedirect(view.path);

  const nav = await getNav();
  const group = nav.find((g) => g.slug === view.category.groupSlug);
  const frozen = view.powerFrozenUntil && Date.parse(view.powerFrozenUntil) > Date.parse(view.updatedAt);

  return (
    <article>
      <JsonLd data={pollJsonLd(view)} />
      <header className={cx(band, "pt-[clamp(16px,3vw,40px)] pb-[clamp(20px,3vw,36px)]")}>
        <div className={wrap}>
          <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted">
            <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {group && (
                <li>
                  <Link href={`/states#${group.slug}`} className="hover:underline">
                    {group.name}
                  </Link>{" "}
                  ›
                </li>
              )}
              <li>
                <Link href={`/${view.category.slug}`} className="hover:underline">
                  {view.category.name}
                </Link>
                {view.subtopic && " ›"}
              </li>
              {view.subtopic && <li>{view.subtopic.name}</li>}
            </ol>
          </nav>
          <div className="mb-4 flex flex-wrap gap-2">
            {view.isDaily ? <Kicker className="bg-lilac">Daily Ballot</Kicker> : <Kicker dot={false} className="bg-olive">{view.tier === "star" ? "Landmark poll" : "Local poll"}</Kicker>}
            {view.secondaryCategory && (
              <Link href={`/${view.secondaryCategory.slug}`} className="rounded-full bg-olive px-3 py-[5px] text-sm font-semibold hover:underline">
                Also in {view.secondaryCategory.name}
              </Link>
            )}
          </div>
          <h1 className={cx(display1, "max-w-[18em] text-[clamp(38px,5vw,68px)]")}>{view.question}</h1>
          <p className="mt-4 mb-0 max-w-[40em] text-[clamp(17px,1.5vw,20px)] text-soft">{view.answerSentence}</p>
          <p className="mt-3 mb-0 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
            <span className="num">{count(view.totals.voters)} voters</span>
            <span aria-hidden="true">·</span>
            <span className="num">{plural(view.totals.arguments, "case")}</span>
            <span aria-hidden="true">·</span>
            <span>
              Updated <time dateTime={view.updatedAt}>{date(view.updatedAt)}</time>
            </span>
            <span aria-hidden="true">·</span>
            <span>{view.askedBy ? <>Asked by <Link href={`/passport/${view.askedBy}`} className="underline">@{view.askedBy}</Link></> : view.isDaily ? "Daily question from the Clerk" : "House poll"}</span>
          </p>
        </div>
      </header>

      <div className={band}>
        <div
          className={cx(
            wrap,
            "grid items-start gap-[clamp(28px,4vw,48px)] [grid-template-areas:'results'_'vote'_'rest']",
            "min-[961px]:grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)] min-[961px]:gap-x-12 min-[961px]:[grid-template-areas:'results_vote'_'rest_vote']",
          )}
        >
            <section aria-label="Results" className="[grid-area:results]">
              {frozen && (
                <p className="mb-4 rounded-row border border-ink bg-paper px-4 py-3 text-[15px]">
                  Voice changes are paused on this poll until {date(view.powerFrozenUntil!)} while marshals check for a brigade. Every vote still counts.
                </p>
              )}
              <Board
                board={view.board}
                boardSize={view.boardSize}
                belowLine={view.belowLine}
                voters={view.totals.voters}
              />
              <p className="mt-2 mb-0 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
                <span>
                  The public record: {plural(view.record.merged, "merge")}, {plural(view.record.removed, "removal")}.{" "}
                  <Link href="/methodology" className="underline">How we count</Link>
                </span>
                <ShareButton path={view.path} question={view.question} />
              </p>
            </section>

          <aside aria-label="Vote" className="self-stretch [grid-area:vote]">
            <div className="min-[961px]:sticky min-[961px]:top-4">
              <VoteBox pollSlug={view.slug} question={view.question} voters={view.totals.voters} />
            </div>
          </aside>

          <div className="grid gap-[clamp(28px,4vw,48px)] [grid-area:rest]">
            {history && history.series.length > 0 && (
              <section aria-labelledby="history-title">
                <h2 id="history-title" className="mb-3 font-display text-[clamp(28px,3vw,36px)] leading-none">
                  How it moved
                </h2>
                <div className="rounded-card border border-line bg-paper p-4 sm:p-6">
                  <RankHistory history={history} />
                </div>
              </section>
            )}

            <ArgumentFeed pollSlug={view.slug} initial={args} board={view.board} total={view.totals.arguments} />
          </div>
        </div>
      </div>
    </article>
  );
}
