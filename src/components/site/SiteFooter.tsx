import Link from "next/link";
import { GoatMark } from "../brand/GoatMark";
import { band, wrap } from "../ui/styles";
import { cx } from "../cx";
import { tagline } from "@/copy";

export function SiteFooter() {
  const links = [
    ["States", "/states"],
    ["Leaderboard", "/leaderboard"],
    ["Ask a question", "/ask"],
    ["Methodology", "/methodology"],
    ["API", "/api/v1/polls"],
  ] as const;
  return (
    <footer className={cx(band, "mt-[clamp(28px,4vw,64px)] bg-olive py-[clamp(28px,4vw,48px)]")}>
      <div className={cx(wrap, "flex flex-wrap items-center justify-between gap-5")}>
        <span className="flex items-center gap-2.5 font-display text-[26px] leading-none">
          <GoatMark className="size-[34px] text-coral" eye="var(--goats-olive)" />
          Republic of GOATs
        </span>
        <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
          {links.map(([label, href]) => (
            <li key={href}>
              <Link href={href} className="hover:underline">
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <span className="text-[13px] text-muted">{tagline} Results are free to cite with a link (CC BY 4.0).</span>
      </div>
    </footer>
  );
}
