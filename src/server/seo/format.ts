/**
 * Number formatting shared by every machine-readable surface, so the page, JSON-LD, llms.txt and
 * the API never disagree. Owner: Discovery.
 */

/** Share 0..1 as a percentage: one decimal under 10%, none above (domain.ts rule). 0.38 -> "38%", 0.043 -> "4.3%". */
export function percent(share: number): string {
  const pct = share * 100;
  if (pct > 0 && pct < 10) return `${(Math.round(pct * 10) / 10).toFixed(1).replace(/\.0$/, "")}%`;
  return `${Math.round(pct)}%`;
}

/** 41200 -> "41,200". Fixed locale so server and client render the same digits. */
export function count(n: number): string {
  return n.toLocaleString("en-GB");
}

/** "2026-12-01T12:00:00.000Z" -> "1 Dec 2026", in UTC so the date never depends on the server's zone. */
export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
