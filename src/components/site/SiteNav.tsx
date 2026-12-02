import Link from "next/link";
import { GoatMark } from "../brand/GoatMark";
import { band, wrap } from "../ui/styles";
import { cx } from "../cx";
import { AccountNav } from "./Account";
import { RulebookLink } from "./Rulebook";

/** Top bar on every page. The Rulebook link lives here and nowhere else, phones included. */
export function SiteNav() {
  return (
    <header className={cx(band, "relative z-10")}>
      <nav aria-label="Main" className={cx(wrap, "flex flex-wrap items-center gap-x-[22px] gap-y-3 py-[18px] max-[600px]:gap-x-2")}>
        <Link href="/" className="flex items-center gap-2.5 font-display text-[26px] leading-none max-[600px]:w-full">
          <GoatMark className="size-[34px] text-coral" />
          Republic of GOATs
        </Link>
        <div className="flex flex-wrap items-center gap-6 font-medium min-[601px]:ml-auto max-[600px]:order-2 max-[600px]:gap-3">
          <Link href="/states" className="hover:underline max-[820px]:hidden">
            States
          </Link>
          <Link href="/#daily-ballot" className="hover:underline max-[820px]:hidden">
            Daily Ballot
          </Link>
          <Link href="/leaderboard" className="hover:underline max-[820px]:hidden">
            Leaderboard
          </Link>
          <Link href="/search" aria-label="Search" className="grid size-10 place-items-center rounded-full hover:bg-olive max-[600px]:size-9">
            <SearchIcon />
          </Link>
          <RulebookLink />
        </div>
        <div className="max-[600px]:order-3 max-[600px]:ml-auto">
          <AccountNav />
        </div>
      </nav>
    </header>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
