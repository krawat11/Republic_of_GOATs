import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PassportCover, PassportStats, StampPage, joinedLine } from "@/components/passport/Passport";
import { ArgumentCard } from "@/components/poll/ArgumentCard";
import { band, display1, wrap } from "@/components/ui/styles";
import { date } from "@/components/format";
import { cx } from "@/components/cx";
import { fixtures } from "@fixtures";
import { getProfile } from "../../_lib/data";

export function generateStaticParams() {
  // Fixtures: the one sample passport. Live: passports render on first request.
  return [{ username: fixtures.profile.username }];
}

export async function generateMetadata({ params }: PageProps<"/passport/[username]">): Promise<Metadata> {
  const { username } = await params;
  const p = await getProfile(username);
  if (!p) return {};
  return { title: `@${p.username}'s passport`, robots: { index: false, follow: true } };
}

/** The public passport. It never lists which answers someone voted for. */
export default async function PassportPage({ params }: PageProps<"/passport/[username]">) {
  const { username } = await params;
  const profile = await getProfile(username);
  if (!profile) notFound();

  return (
    <div className={cx(band, "py-[clamp(20px,4vw,56px)]")}>
      <div className={cx(wrap, "grid gap-[clamp(28px,4vw,56px)]")}>
        <section className="grid items-center gap-[clamp(28px,4vw,56px)] min-[820px]:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
          <PassportCover profile={profile} />
          <div>
            <p className="m-0 text-muted">{joinedLine(profile)}</p>
            <h1 className={cx(display1, "mt-2 mb-1 break-words")}>{profile.displayName ?? `@${profile.username}`}</h1>
            {profile.displayName && <p className="m-0 text-soft">@{profile.username}</p>}
            {profile.suspendedUntil && (
              <p className="mt-4 mb-0 rounded-row border border-ink bg-paper px-4 py-3 font-semibold">
                Voting rights suspended until {date(profile.suspendedUntil)}.
              </p>
            )}
            <div className="mt-6">
              <PassportStats profile={profile} />
            </div>
          </div>
        </section>

        <section aria-labelledby="stamps">
          <h2 id="stamps" className="mb-4 font-display text-[clamp(28px,3vw,40px)] leading-none">
            Stamps <span className="num text-muted">{profile.stamps.length}</span>
          </h2>
          <StampPage stamps={profile.stamps} />
        </section>

        {profile.bestArgument && (
          <section aria-labelledby="best-case" className="max-w-[760px]">
            <h2 id="best-case" className="mb-4 font-display text-[clamp(28px,3vw,40px)] leading-none">
              Best case
            </h2>
            <ArgumentCard argument={profile.bestArgument} showPoll={{ question: profile.bestArgument.pollQuestion, path: profile.bestArgument.pollPath }} />
          </section>
        )}
      </div>
    </div>
  );
}
