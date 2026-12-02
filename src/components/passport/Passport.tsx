import type { ProfileView, Stamp as StampData } from "@/contracts/domain";
import { Seal } from "../brand/GoatMark";
import { count, month, voterNo } from "../format";
import { cx } from "../cx";

const roleLabel = { owner: "The Speaker", moderator: "Marshal", voter: null } as const;

/** The passport cover: lilac booklet, seal, name and voter number. */
export function PassportCover({ profile }: { profile: ProfileView }) {
  const role = roleLabel[profile.role];
  return (
    <div className="relative mx-auto w-full max-w-[340px] -rotate-2 rounded-[18px] border-[1.5px] border-ink bg-lilac p-3 shadow-[8px_10px_0_rgb(0_0_0/.08)]">
      <div className="flex flex-col items-center rounded-[12px] border border-ink/25 px-5 pt-6 pb-7 text-center">
        <p className="m-0 text-[12px] font-semibold tracking-[3px]">REPUBLIC OF GOATS</p>
        <Seal id={`passport-${profile.username}`} eye="var(--goats-lilac)" className="my-5 size-[120px] text-coral" />
        <p className="m-0 font-display text-[40px] leading-none">Passport</p>
        <p className="num mt-2 mb-0 text-[13px]">Voter no. {voterNo(profile.voterNumber)}</p>
      </div>
      {(profile.isFoundingVoter || role) && (
        <div className="absolute -right-3 -bottom-3 flex flex-col items-end gap-1.5">
          {role && <span className="rotate-3 rounded-full border-[1.5px] border-ink bg-ink px-3 py-1 text-[12px] font-semibold text-butter">{role}</span>}
          {profile.isFoundingVoter && (
            <span className="rotate-3 rounded-full border-[1.5px] border-ink bg-sage px-3 py-1 text-[12px] font-semibold">Founding voter</span>
          )}
        </div>
      )}
    </div>
  );
}

export function PassportStats({ profile }: { profile: ProfileView }) {
  const items = [
    ["Votes cast", profile.stats.votes],
    ["Seconds received", profile.stats.secondsReceived],
    ["Polls asked", profile.stats.pollsAsked],
    ["Voters on their polls", profile.stats.votersOnMyPolls],
  ] as const;
  return (
    <dl className="m-0 grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
      {items.map(([label, n]) => (
        <div key={label} className="rounded-row border border-line bg-paper px-4 py-3">
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="num m-0 font-display text-[clamp(30px,3vw,40px)] leading-none">{count(n)}</dd>
        </div>
      ))}
    </dl>
  );
}

const stampDate = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "2-digit", timeZone: "UTC" });

/** A state stamp. Three shapes in turn, in ink and sage (coral stays for the #1 answer). */
export function Stamp({ stamp, index }: { stamp: StampData; index: number }) {
  const v = index % 3;
  const rot = [-8, 5, -3, 9, -6][index % 5];
  const when = stampDate.format(new Date(stamp.firstVoteAt)).toUpperCase();
  return (
    <a
      href={`/${stamp.categorySlug}`}
      style={{ rotate: `${rot}deg` }}
      className={cx(
        "grid place-items-center text-center transition-transform hover:scale-105",
        v === 0 && "size-[116px] rounded-full border-[3px] border-ink p-3 outline outline-1 outline-offset-[-9px] outline-ink",
        v === 1 && "h-[72px] w-[136px] rounded-[6px] border-[1.5px] border-ink bg-sage px-2",
        v === 2 && "h-[78px] w-[138px] rounded-[50%] border-2 border-ink px-3",
      )}
    >
      <span>
        <span className={cx("block leading-none", v === 1 ? "font-display text-[24px]" : "text-[13px] font-bold tracking-wide uppercase")}>
          {stamp.categoryName}
        </span>
        <span className="mt-1 block text-[10px] tracking-wide">FIRST VOTE · {when}</span>
      </span>
    </a>
  );
}

export function StampPage({ stamps }: { stamps: StampData[] }) {
  if (!stamps.length) return <p className="text-soft">No stamps yet. Every state you vote in adds one.</p>;
  return (
    <div className="rounded-card border-[1.5px] border-ink bg-paper bg-[repeating-linear-gradient(transparent_0_35px,var(--goats-olive)_35px_36px)] p-[clamp(18px,3vw,32px)]">
      <ul className="m-0 flex list-none flex-wrap items-center justify-center gap-x-6 gap-y-5 p-0 min-[700px]:justify-start">
        {stamps.map((s, i) => (
          <li key={s.categorySlug}>
            <Stamp stamp={s} index={i} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function joinedLine(profile: ProfileView) {
  return `Voter since ${month(profile.joinedAt)}`;
}
