import type { RankHistory as RankHistoryData } from "@/contracts/domain";
import { pct } from "../format";

/**
 * Top-5 share over time, from the daily snapshots. Plain SVG with direct labels (no legend to
 * decode). The current #1 is coral; the rest step down from ink to grey.
 */
const STROKES = ["var(--goats-coral)", "var(--goats-ink)", "#6b6b5c", "var(--goats-bar)", "#b3b39e"];

export function RankHistory({ history }: { history: RankHistoryData }) {
  const series = history.series.filter((s) => s.points.length > 1);
  if (!series.length) return null;
  const dates = [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort();
  const max = Math.max(...series.flatMap((s) => s.points.map((p) => p.share)), 0.05);
  const W = 520, H = 240, L = 22, R = 150, T = 12, B = 28;
  const x = (d: string) => L + (dates.indexOf(d) / Math.max(1, dates.length - 1)) * (W - L - R);
  const y = (s: number) => T + (1 - s / (max * 1.1)) * (H - T - B);
  const fmt = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

  // Keep end labels from colliding: nudge apart by at least 14px.
  const ends = series
    .map((s, i) => ({ i, y: y(s.points.at(-1)!.share) }))
    .sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 15) ends[k].y = ends[k - 1].y + 15;
  const labelY = new Map(ends.map((e) => [e.i, e.y]));

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-labelledby="rank-history-title">
        <title id="rank-history-title">
          {`Share of the weighted vote since ${fmt.format(new Date(dates[0]))}: ` +
            series.map((s) => `${s.name} ${pct(s.points[0].share)} to ${pct(s.points.at(-1)!.share)}`).join("; ")}
        </title>
        {[0, 0.5, 1].map((f) => (
          <line key={f} x1={L} x2={W - R} y1={T + f * (H - T - B)} y2={T + f * (H - T - B)} stroke="var(--goats-olive)" />
        ))}
        {dates.map((d) => (
          <text key={d} x={x(d)} y={H - 8} fontSize="12" fill="var(--goats-text-muted)" textAnchor="middle" fontFamily="var(--font-figtree)">
            {fmt.format(new Date(d))}
          </text>
        ))}
        {series.map((s, i) => {
          const pts = s.points.map((p) => `${x(p.date)},${y(p.share)}`).join(" ");
          const last = s.points.at(-1)!;
          return (
            <g key={s.answerId}>
              <polyline points={pts} fill="none" stroke={STROKES[i] ?? STROKES[4]} strokeWidth={i === 0 ? 3 : 2} strokeLinejoin="round" strokeLinecap="round" />
              <circle cx={x(last.date)} cy={y(last.share)} r={i === 0 ? 4.5 : 3.5} fill={STROKES[i] ?? STROKES[4]} />
              <text className="max-[600px]:hidden" x={W - R + 10} y={labelY.get(i)! + 4} fontSize="13" fill="var(--goats-ink)" fontFamily="var(--font-figtree)" fontWeight={i === 0 ? 700 : 500}>
                {s.name.length > 15 ? `${s.name.slice(0, 14)}…` : s.name} {pct(last.share)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-3 min-[601px]:hidden">
        <ul className="m-0 grid list-none gap-1 p-0 text-sm">
          {series.map((s, i) => (
            <li key={s.answerId} className="flex items-center gap-2">
              <span className="h-[3px] w-4 rounded-full" style={{ background: STROKES[i] ?? STROKES[4] }} aria-hidden="true" />
              <span className="flex-1">{s.name}</span>
              <span className="num">{pct(s.points.at(-1)!.share)}</span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
