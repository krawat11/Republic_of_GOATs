import { Seal } from "./GoatMark";
import { voterNo } from "../format";

/**
 * The hero illustration: an open voter passport with state stamps behind the lilac cover.
 * Pure SVG from the Almanac render. Colours come from the tokens.
 */
export function PassportArt({
  voterNumber = 4218,
  stamps = ["Football", "Cinema", "Food"],
  dateLabel = "01 DEC 26",
}: {
  voterNumber?: number;
  stamps?: [string, string, string] | string[];
  dateLabel?: string;
}) {
  const [a = "Football", b = "Cinema", c = "Food"] = stamps;
  const lines = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <svg viewBox="0 0 420 430" role="img" aria-label="A Republic of GOATs voter passport with state stamps" className="block h-auto w-full">
      <rect x="148" y="46" width="250" height="340" rx="16" fill="rgb(0 0 0 / .07)" transform="rotate(5 270 220) translate(6 8)" />
      <g transform="rotate(5 270 220)">
        <rect x="148" y="46" width="250" height="340" rx="16" fill="var(--goats-paper)" stroke="var(--goats-ink)" strokeWidth="1.5" />
        <g stroke="var(--goats-olive)" strokeWidth="1">
          {lines.map((i) => (
            <line key={i} x1="168" x2="378" y1={96 + i * 36} y2={96 + i * 36} />
          ))}
        </g>
        <g transform="translate(320 120) rotate(-14)">
          <circle r="46" fill="none" stroke="var(--goats-coral)" strokeWidth="3" />
          <circle r="37" fill="none" stroke="var(--goats-coral)" strokeWidth="1.2" />
          <text textAnchor="middle" y="-6" fontFamily="var(--font-figtree)" fontWeight="700" fontSize="13" fill="var(--goats-coral)">
            {a.toUpperCase()}
          </text>
          <text textAnchor="middle" y="12" fontFamily="var(--font-figtree)" fontSize="10" fill="var(--goats-coral)">
            VOTED · {dateLabel}
          </text>
        </g>
        <g transform="translate(300 232) rotate(8)">
          <rect x="-56" y="-30" width="112" height="60" rx="6" fill="var(--goats-sage)" stroke="var(--goats-ink)" strokeWidth="1.2" />
          <text textAnchor="middle" y="-4" fontFamily="var(--font-instrument-serif)" fontSize="24" fill="var(--goats-ink)">
            {b}
          </text>
          <text textAnchor="middle" y="16" fontFamily="var(--font-figtree)" fontSize="10" fill="var(--goats-ink)">
            14 VOTES CAST
          </text>
        </g>
        <g transform="translate(336 322) rotate(-6)">
          <ellipse rx="50" ry="30" fill="none" stroke="var(--goats-ink)" strokeWidth="2" />
          <text textAnchor="middle" y="-2" fontFamily="var(--font-figtree)" fontWeight="700" fontSize="12" fill="var(--goats-ink)">
            {c.toUpperCase()}
          </text>
          <text textAnchor="middle" y="13" fontFamily="var(--font-figtree)" fontSize="9.5" fill="var(--goats-ink)">
            VOTER SINCE 2026
          </text>
        </g>
      </g>
      <rect x="30" y="86" width="232" height="318" rx="16" fill="rgb(0 0 0 / .08)" transform="rotate(-7 146 245) translate(8 10)" />
      <g transform="rotate(-7 146 245)">
        <rect x="30" y="86" width="232" height="318" rx="16" fill="var(--goats-lilac)" stroke="var(--goats-ink)" strokeWidth="1.5" />
        <rect x="44" y="100" width="204" height="290" rx="10" fill="none" stroke="var(--goats-ink)" strokeOpacity=".25" />
        <text x="146" y="146" textAnchor="middle" fontFamily="var(--font-figtree)" fontWeight="600" fontSize="12" letterSpacing="3" fill="var(--goats-ink)">
          REPUBLIC OF GOATS
        </text>
        <svg x="86" y="170" width="120" height="120" style={{ color: "var(--goats-coral)" }}>
          <Seal id="hero-passport" eye="var(--goats-lilac)" />
        </svg>
        <text x="146" y="336" textAnchor="middle" fontFamily="var(--font-instrument-serif)" fontSize="40" fill="var(--goats-ink)">
          Passport
        </text>
        <text x="146" y="362" textAnchor="middle" fontFamily="var(--font-figtree)" fontSize="11" fill="var(--goats-ink)">
          Voter no. {voterNo(voterNumber)}
        </text>
      </g>
    </svg>
  );
}
