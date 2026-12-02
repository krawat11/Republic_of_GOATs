/**
 * Display formatting shared by every component. Numbers are en-GB with thin rules:
 * shares under 10% get one decimal, above that none (src/contracts/domain.ts Share).
 */

const nf = new Intl.NumberFormat("en-GB");

/** 0.384 -> "38%", 0.027 -> "2.7%". */
export function pct(share: number): string {
  const p = share * 100;
  if (p > 0 && p < 10) return `${p.toFixed(1)}%`;
  return `${Math.round(p)}%`;
}

/** 41200 -> "41,200". */
export function count(n: number): string {
  return nf.format(n);
}

/** 1204388 -> "1.2M", 48210 -> "48k", 912 -> "912". */
export function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

/** 4.23 -> "×4.2", 1 -> "×1". */
export function voice(v: number): string {
  const r = Math.round(v * 10) / 10;
  return `×${Number.isInteger(r) ? r : r.toFixed(1)}`;
}

/** Voter numbers read like a passport: 4218 -> "004 218". */
export function voterNo(n: number): string {
  const s = String(n).padStart(6, "0");
  return `${s.slice(0, 3)} ${s.slice(3)}`;
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

/** "1 Dec 2026". */
export function date(iso: string): string {
  return dateFmt.format(new Date(iso));
}

/** "October 2026". */
export function month(iso: string): string {
  return monthFmt.format(new Date(iso));
}

/** "14:05 GMT". */
export function timeOfDay(iso: string): string {
  return `${timeFmt.format(new Date(iso))} GMT`;
}

/** "3h ago", "2 days ago", falls back to the date after a week. Needs a `now` so renders stay pure. */
export function ago(iso: string, now: number): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86_400) {
    const d = Math.floor(s / 86_400);
    return d === 1 ? "yesterday" : `${d} days ago`;
  }
  return date(iso);
}

const SKIP = /^(of|the|and|a|an|de|da|la|le)$/i;

/** "Lionel Messi" -> "LM", "The Godfather" -> "G", "tiki_taka_tom" -> "TT". */
export function initials(name: string): string {
  const words = name
    .replace(/[_.-]+/g, " ")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(" ")
    .filter((w) => w && !SKIP.test(w));
  const letters = words.slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return letters || name.slice(0, 1).toUpperCase();
}

/** Plural helper: plural(1, "voter") -> "1 voter", plural(3, "case") -> "3 cases". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${count(n)} ${n === 1 ? one : many}`;
}
