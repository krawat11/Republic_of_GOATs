import type { Metadata } from "next";
import Link from "next/link";
import { band, displayHero, wrap } from "@/components/ui/styles";
import { count, pct } from "@/components/format";
import { cx } from "@/components/cx";
import { getLanding } from "../_lib/data";

export const metadata: Metadata = {
  title: "Hall of GOATs",
  description: "The biggest polls in the Republic of GOATs, by number of voters, and who leads each one.",
  alternates: { canonical: "/leaderboard" },
};

export default async function LeaderboardPage() {
  const { rows } = await getLanding();
  const polls = rows.mostVoted;
  return (
    <div className={cx(band, "py-[clamp(20px,4vw,56px)]")}>
      <div className={cx(wrap, "max-w-[960px]")}>
        <h1 className={cx(displayHero, "mb-4 text-[clamp(46px,6.5vw,96px)]")}>Hall of GOATs</h1>
        <p className="mb-8 max-w-[34em] text-[clamp(17px,1.5vw,20px)] text-soft">
          The biggest arguments in the Republic, ranked by how many voters have weighed in.
        </p>
        <ol className="m-0 list-none p-0">
          {polls.map((p, i) => (
            <li key={p.slug} className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-baseline gap-[14px] border-t border-rule py-[18px]">
              <span className="font-display text-[length:var(--goats-display-rank)] leading-none text-coral">{i + 1}</span>
              <span>
                <Link href={p.path} className="font-display text-[clamp(22px,2.4vw,28px)] leading-[1.1] hover:underline">
                  {p.question}
                </Link>
                <small className="mt-1 block text-sm text-muted">
                  {p.category.name}
                  {p.top[0] && ` · ${p.top[0].name} holds the chair with ${pct(p.top[0].share)}`}
                </small>
              </span>
              <span className="num text-right">
                {count(p.voters)}
                <small className="block text-[12px] text-muted">voters</small>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
