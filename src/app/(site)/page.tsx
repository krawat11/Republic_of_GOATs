import Link from "next/link";
import type { PollCard } from "@/contracts/domain";
import { PassportArt } from "@/components/brand/PassportArt";
import { ChamberTabs } from "@/components/poll/ChamberTabs";
import { Avatar } from "@/components/ui/Avatar";
import { Kicker } from "@/components/ui/Bits";
import { band, button, card, displayHero, display1, sectionTitle, wrap } from "@/components/ui/styles";
import { SearchForm } from "@/components/site/SearchForm";
import { compact, count, pct, timeOfDay } from "@/components/format";
import { cx } from "@/components/cx";
import { getLanding } from "./_lib/data";

export default async function LandingPage() {
  const { rows, nav } = await getLanding();
  const [daily, alsoDaily] = rows.daily;
  const trendingChips = [...rows.trending, ...rows.mostVoted].slice(0, 4);

  return (
    <>
      <section className={cx(band, "py-[clamp(28px,4vw,64px)]")}>
        <div className={cx(wrap, "grid items-center gap-[clamp(20px,4vw,60px)] min-[821px]:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)]")}>
          <div>
            <h1 className={cx(displayHero, "mb-[22px]")}>Settle the world&apos;s greatest arguments.</h1>
            <p className="mb-[26px] max-w-[32em] text-[clamp(17px,1.5vw,20px)] text-soft">
              Every voter gets one vote on every question. Answers win seats as votes come in, and the results are certified for anyone to share, or cite.
            </p>
            <SearchForm />
            <ul className="mt-[14px] flex list-none flex-wrap gap-2 p-0 text-sm" aria-label="Trending polls">
              {trendingChips.map((p) => (
                <li key={p.slug}>
                  <Link href={p.path} className="inline-block rounded-full bg-olive px-3 py-[5px] hover:bg-[#d8d8c0]">
                    {shortQuestion(p.question)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="max-w-[420px] max-[820px]:mx-auto min-[821px]:max-w-none">
            <PassportArt />
          </div>
        </div>
      </section>

      {daily && (
        <section id="daily-ballot" className={cx(band, "scroll-mt-4")} aria-labelledby="daily-title">
          <div className={cx(wrap, "grid items-center gap-[clamp(20px,4vw,56px)] rounded-panel bg-olive p-[clamp(22px,4vw,48px)] min-[821px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]")}>
            <div>
              <Kicker>Today&apos;s Daily Ballot</Kicker>
              <h2 id="daily-title" className={cx(display1, "mt-4 mb-3")}>
                {daily.question}
              </h2>
              <p className="mb-5 text-[#4a4a40]">
                Posted by the Clerk at {timeOfDay(daily.updatedAt)}. <span className="num">{count(daily.voters)}</span> voters so far.
              </p>
              <Link href={daily.path} className={button("ink")}>
                Cast your vote
              </Link>
              {alsoDaily && (
                <p className="mt-6 mb-0 text-[15px]">
                  Also on today&apos;s ballot:{" "}
                  <Link href={alsoDaily.path} className="font-semibold underline underline-offset-2">
                    {alsoDaily.question}
                  </Link>
                </p>
              )}
            </div>
            <DailyOptions poll={daily} />
          </div>
        </section>
      )}

      <section className={cx(band, "py-[clamp(28px,4vw,64px)]")}>
        <div className={wrap}>
          <ChamberTabs
            rows={[
              { key: "neck", label: "Neck and neck", polls: rows.neckAndNeck, empty: "No close races right now." },
              { key: "trending", label: "Hottest", polls: rows.trending },
              { key: "movers", label: "Biggest movers", polls: rows.movers, empty: "No big moves this week." },
            ]}
          />
        </div>
      </section>

      <section className={band}>
        <div className={cx(wrap, "grid gap-[clamp(20px,4vw,56px)] min-[821px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]")}>
          <div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className={sectionTitle}>The leaderboard</h2>
              <Link href="/leaderboard" className="font-semibold underline underline-offset-2">
                Hall of GOATs
              </Link>
            </div>
            <Leaderboard polls={rows.mostVoted.slice(0, 5)} />
          </div>
          <div className="rounded-[24px] bg-lilac p-[26px]">
            <h2 className="font-display text-[36px] leading-none tracking-[-0.02em]">Browse the states</h2>
            <ul className="m-0 mt-[18px] list-none p-0">
              {nav.map((g) => (
                <li key={g.slug} className="grid items-baseline gap-x-3 gap-y-0.5 border-t border-ink/20 py-3 min-[600px]:grid-cols-[auto_minmax(0,1fr)]">
                  <Link href={`/states#${g.slug}`} className="font-semibold hover:underline">
                    {g.name}
                  </Link>
                  <span className="text-sm text-soft min-[600px]:text-right">{g.categories.map((c) => c.name).join(" · ")}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}

/** "Who is the greatest footballer of all time?" -> "Greatest footballer". Chips only. */
function shortQuestion(q: string): string {
  const m = q.match(/(?:greatest|best|most \w+)\s+(.+?)(?:\s+of all time|\s+ever|\s+in the world)?\?$/i);
  if (!m) return q;
  const word = q.match(/greatest|best|most \w+/i)?.[0] ?? "";
  const s = `${word} ${m[1]}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function DailyOptions({ poll }: { poll: PollCard }) {
  if (!poll.top.length) return <p className={cx(card, "p-6")}>Nobody has voted yet. Be the first.</p>;
  const leader = poll.top[0].share;
  return (
    <ol className="m-0 grid list-none gap-2.5 p-0" aria-label="Current standings">
      {poll.top.map((row, i) => (
        <li key={row.answerId} className="relative flex items-center gap-3 overflow-hidden rounded-row bg-paper py-3 pr-[18px] pl-3 font-semibold">
          <span aria-hidden="true" className={cx("absolute inset-y-0 left-0", i === 0 ? "bg-coral-tint" : "bg-lilac")} style={{ width: `${(row.share / leader) * 70}%` }} />
          <Avatar name={row.name} index={i} className="relative" />
          <span className="relative flex-1 truncate">{row.name}</span>
          <b className="num relative">{pct(row.share)}</b>
        </li>
      ))}
      {poll.answersInRunning > poll.top.length && (
        <li className="px-3 text-sm text-[#4a4a40]">+{poll.answersInRunning - poll.top.length} more answers in the running</li>
      )}
    </ol>
  );
}

function Leaderboard({ polls }: { polls: PollCard[] }) {
  return (
    <ol className="m-0 mt-[18px] list-none p-0">
      {polls.map((p, i) => (
        <li key={p.slug} className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-baseline gap-[14px] border-t border-rule py-[14px]">
          <span className="font-display text-[length:var(--goats-display-rank)] leading-none text-coral">{i + 1}</span>
          <span>
            <Link href={p.path} className="hover:underline">
              {p.question}
            </Link>
            {p.top[0] && (
              <small className="block text-sm text-muted">
                {p.top[0].name} leads with {pct(p.top[0].share)}
              </small>
            )}
          </span>
          <span className="num">{compact(p.voters)}</span>
        </li>
      ))}
    </ol>
  );
}
