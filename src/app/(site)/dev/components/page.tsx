import type { Metadata } from "next";
import { fixtures } from "@fixtures";
import { GoatMark, Seal } from "@/components/brand/GoatMark";
import { PassportArt } from "@/components/brand/PassportArt";
import { PassportCover, PassportStats, StampPage } from "@/components/passport/Passport";
import { ArgumentCard } from "@/components/poll/ArgumentCard";
import { Board } from "@/components/poll/Board";
import { PollCard, PollShelf } from "@/components/poll/PollCard";
import { RankHistory } from "@/components/poll/RankHistory";
import { VoteBox } from "@/components/poll/VoteBox";
import { GalleryActions } from "@/components/site/GalleryActions";
import { RulebookContent } from "@/components/site/RulebookContent";
import { SearchForm } from "@/components/site/SearchForm";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, Chip, Kicker, ShareBar } from "@/components/ui/Bits";
import { Segmented } from "@/components/ui/Segmented";
import { band, button, display1, display2, displayHero, sectionTitle, wrap } from "@/components/ui/styles";
import { cx } from "@/components/cx";

export const metadata: Metadata = { title: "Component gallery", robots: { index: false, follow: false } };

/**
 * Gate B: the component gallery. Every Almanac component in every state, on fixtures. Compare
 * against the round-2 render at phone (390px) and laptop (1280px) width.
 */
export default function Gallery() {
  const { pollBig, pollSmall, pollEmpty, landing, categoryFootball, profile } = fixtures;
  const splitCard = landing.daily[0];
  const fewAnswers = { ...pollEmpty.view, slug: "few" };
  const cardFew = { ...landing.trending[0], slug: "few-card", top: [], answersInRunning: 4, badge: null };
  const cardEmpty = { ...landing.trending[0], slug: "empty-card", top: [], answersInRunning: 0, voters: 0, badge: null };
  const args = pollBig.arguments;
  const mine = { ...args[0], id: "mine", isMine: true, author: { username: "tiki_taka_tom", voterNumber: 412 } };

  return (
    <div className={cx(band, "py-10")}>
      <div className={cx(wrap, "grid grid-cols-[minmax(0,1fr)] gap-16")}>
        <header>
          <Kicker>Gate B</Kicker>
          <h1 className={cx(displayHero, "mt-4")}>Component gallery</h1>
          <p className="max-w-[40em] text-soft">
            Every component on fixture data. Sign in with the preview buttons to see voter states; the vote box answers the magic inputs
            &ldquo;ronaldo&rdquo;, &ldquo;christiano&rdquo;, &ldquo;flip&rdquo;, &ldquo;slur&rdquo; and any unknown name (the lobby).
          </p>
          <GalleryActions />
        </header>

        <Section title="Palette and type">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
            {[
              ["butter", "bg-butter", "Page"],
              ["paper", "bg-paper", "Cards"],
              ["olive", "bg-olive", "Panels"],
              ["coral", "bg-coral", "#1 and Vote only"],
              ["coral-tint", "bg-coral-tint", "#1 bar on panels"],
              ["lilac", "bg-lilac", "Default button"],
              ["sage", "bg-sage", "Stamps"],
              ["ink", "bg-ink text-butter", "Text, dark button"],
            ].map(([name, cls, use]) => (
              <div key={name} className={cx("rounded-row border border-line p-4", cls)}>
                <b className="block">{name}</b>
                <small>{use}</small>
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-3">
            <p className={displayHero}>Settle it.</p>
            <p className={display1}>Who is the greatest footballer of all time?</p>
            <p className={display2}>The Rulebook</p>
            <p className="font-display text-[26px] leading-[1.08]">Card question in Instrument Serif</p>
            <p>Body in Figtree, 17px. Numbers are tabular: <span className="num">41,200 · 38% · ×4.2</span></p>
            <p className="text-sm text-muted">Meta line in muted, 14px.</p>
          </div>
        </Section>

        <Section title="Buttons, chips, badges">
          <div className="flex flex-wrap items-center gap-3">
            <button className={button("lilac")}>Get your passport</button>
            <button className={button("ink")}>Search</button>
            <button className={button("coral")}>Vote</button>
            <button className={button("paper")}>Second</button>
            <button className={button("ghost")}>Reply</button>
            <button className={button("lilac")} disabled>
              Disabled
            </button>
            <button className={button("lilac", "sm")}>Small</button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Kicker>Today&apos;s Daily Ballot</Kicker>
            <Chip>Greatest footballer</Chip>
            <Chip active>All answers</Chip>
            <Badge badge="daily" />
            <Badge badge="neck_and_neck" />
            <Badge badge="new_number_one" />
            <Segmented label="Demo" tabs={[{ key: "a", label: "Hottest" }, { key: "b", label: "Most popular" }, { key: "c", label: "Closest" }]} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {["Lionel Messi", "Cristiano Ronaldo", "Pelé", "The Godfather", "tiki_taka_tom"].map((n, i) => (
              <Avatar key={n} name={n} index={i} />
            ))}
            <Avatar name="Lionel Messi" size="lg" />
            <Avatar name="Lionel Messi" size="sm" />
            <div className="w-48">
              <ShareBar width={1} lead />
              <ShareBar width={0.6} className="mt-2" />
            </div>
          </div>
          <SearchForm className="mt-4" />
        </Section>

        <Section title="Brand">
          <div className="flex flex-wrap items-center gap-8">
            <GoatMark className="size-16 text-coral" />
            <Seal id="gallery" className="size-32 text-coral" />
            <div className="w-[320px]">
              <PassportArt />
            </div>
          </div>
        </Section>

        <Section title="Poll cards">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-4">
            <PollCard poll={landing.mostVoted[0]} />
            <PollCard poll={splitCard} />
            <PollCard poll={landing.neckAndNeck[0]} />
            <PollCard poll={cardFew} />
            <PollCard poll={cardEmpty} />
            <PollCard poll={landing.mostVoted[1]} size="lg" />
          </div>
          <h3 className="mt-8 mb-3 font-semibold">Shelf (scrolls sideways)</h3>
          <PollShelf polls={categoryFootball.shelves.flatMap((s) => s.polls)} />
        </Section>

        <Section title="Board">
          <div className="grid gap-10 min-[961px]:grid-cols-2">
            <div>
              <Label>Big poll, 6 seats, 14 in the lobby</Label>
              <Board board={pollBig.view.board} boardSize={pollBig.view.boardSize} belowLine={pollBig.view.belowLine} voters={pollBig.view.totals.voters} />
            </div>
            <div>
              <Label>Split decision (weighted and headcount disagree)</Label>
              <Board board={splitCard.top} boardSize={splitCard.top.length} belowLine={{ answers: 6, share: 0.13, names: ["Alain Prost", "Jim Clark", "Juan Manuel Fangio"] }} voters={splitCard.voters} />
            </div>
            <div>
              <Label>Under 50 voters</Label>
              <Board board={pollSmall.view.board} boardSize={pollSmall.view.boardSize} belowLine={pollSmall.view.belowLine} voters={pollSmall.view.totals.voters} />
            </div>
            <div className="grid gap-6">
              <div>
                <Label>Answers in the running, none seated</Label>
                <Board board={[]} boardSize={0} belowLine={{ answers: 4, share: 1, names: [] }} voters={7} answersInRunning={4} />
              </div>
              <div>
                <Label>Empty poll</Label>
                <Board board={fewAnswers.board} boardSize={0} belowLine={fewAnswers.belowLine} voters={0} />
              </div>
            </div>
          </div>
        </Section>

        <Section title="Vote box">
          <div className="grid gap-6 min-[961px]:grid-cols-2">
            <div>
              <Label>Live on the big poll (preview-sign in as Voter #412 to see &ldquo;Your vote&rdquo;)</Label>
              <VoteBox pollSlug={pollBig.view.slug} question={pollBig.view.question} voters={pollBig.view.totals.voters} />
            </div>
            <div>
              <Label>Under-50 poll (#412&apos;s pick is in the lobby)</Label>
              <VoteBox pollSlug={pollSmall.view.slug} question={pollSmall.view.question} voters={pollSmall.view.totals.voters} />
            </div>
          </div>
        </Section>

        <Section title="Cases">
          <div className="grid max-w-[760px] gap-3">
            {args.map((a) => (
              <ArgumentCard key={a.id} argument={a} leaderAnswerId={pollBig.view.board[0].answerId} />
            ))}
            <Label>Your own case</Label>
            <ArgumentCard argument={mine} leaderAnswerId={pollBig.view.board[0].answerId} />
          </div>
        </Section>

        {pollBig.history && (
          <Section title="Rank history">
            <div className="max-w-[760px] rounded-card border border-line bg-paper p-6">
              <RankHistory history={pollBig.history} />
            </div>
          </Section>
        )}

        <Section title="Passport">
          <div className="grid items-center gap-10 min-[820px]:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
            <PassportCover profile={profile} />
            <PassportStats profile={profile} />
          </div>
          <div className="mt-8">
            <StampPage stamps={profile.stamps} />
          </div>
        </Section>

        <Section title="Rulebook (pop-up body)">
          <div className="max-w-[760px] rounded-[24px] border-[1.5px] border-ink bg-butter px-6 py-2">
            <RulebookContent />
          </div>
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className={cx(sectionTitle, "mb-6 border-b border-rule pb-3")}>{title}</h2>
      {children}
    </section>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <p className="mb-3 text-sm font-semibold tracking-wide text-muted uppercase">{children}</p>;
}
