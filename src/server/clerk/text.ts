/**
 * Small text rules the Clerk applies before and after asking the model. Pure functions.
 */
import { normalise } from "@/lib/normalise";
import type { SlotSpec, TemplateRow } from "./store";

/** "Who is the greatest {0} of all time?" + ["footballer"] */
export function fillTemplate(pattern: string, slots: string[]): string {
  return pattern.replace(/\{(\d+)\}/g, (_, index: string) => slots[Number(index)] ?? "");
}

export function slotCount(pattern: string): number {
  const indexes = [...pattern.matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1]));
  return indexes.length ? Math.max(...indexes) + 1 : 0;
}

export type SlotProblem = { slot: number; problem: "missing" | "too_short" | "too_long" | "link" | "contact" | "symbols" };

const URL_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|ly|gg|co)\b)/i;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
/** 9+ digits once spaces, dots, dashes and brackets are removed: a phone number, not a score. */
const PHONE_RE = /(\+?\d[\d\s().-]{7,}\d)/;

export function hasEmail(text: string): boolean {
  return EMAIL_RE.test(text);
}

export function hasPhoneNumber(text: string): boolean {
  const match = text.match(PHONE_RE);
  if (!match) return false;
  return match[1].replace(/\D/g, "").length >= 9;
}

export function hasLink(text: string): boolean {
  return URL_RE.test(text);
}

export function checkSlots(template: TemplateRow, slots: string[]): SlotProblem[] {
  const problems: SlotProblem[] = [];
  const count = Math.max(slotCount(template.pattern), template.slotSpecs.length);
  for (let i = 0; i < count; i++) {
    const spec: SlotSpec = template.slotSpecs[i] ?? { label: `slot ${i}` };
    const value = (slots[i] ?? "").trim();
    if (!value) problems.push({ slot: i, problem: "missing" });
    else if (value.length < (spec.min ?? 2)) problems.push({ slot: i, problem: "too_short" });
    else if (value.length > (spec.max ?? 40)) problems.push({ slot: i, problem: "too_long" });
    else if (hasLink(value)) problems.push({ slot: i, problem: "link" });
    else if (hasEmail(value) || hasPhoneNumber(value)) problems.push({ slot: i, problem: "contact" });
    else if (!/[\p{L}\p{N}]/u.test(value)) problems.push({ slot: i, problem: "symbols" });
  }
  return problems;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/** 0..1, 1 = identical. On normalised strings. */
export function similarity(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  return longest === 0 ? 1 : 1 - levenshtein(a, b) / longest;
}

export function tokens(normalised: string): string[] {
  return normalised.split(" ").filter(Boolean);
}

/** Every token of `part` appears in `whole` ("messi" in "lionel messi"). */
export function isTokenSubset(part: string, whole: string): boolean {
  const wholeTokens = new Set(tokens(whole));
  const partTokens = tokens(part);
  return partTokens.length > 0 && partTokens.length < wholeTokens.size && partTokens.every((t) => wholeTokens.has(t));
}

/** Same words, any order ("ronaldo cristiano"). */
export function sameTokens(a: string, b: string): boolean {
  const x = tokens(a).sort().join(" ");
  const y = tokens(b).sort().join(" ");
  return x.length > 0 && x === y;
}

/** Light singularisation so "footballers" and "footballer" compare equal. */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith("es") && /(ch|sh|x|ss)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** Normalised question with light stemming, for exact-duplicate checks. */
export function questionKey(question: string): string {
  return tokens(normalise(question)).map(stem).join(" ");
}

/** A tidied slot may only change case, spacing, punctuation or plural, never meaning. */
export function isCosmeticEdit(before: string, after: string): boolean {
  const a = questionKey(before);
  const b = questionKey(after);
  if (a === b) return true;
  return a.length >= 6 && levenshtein(a, b) <= 2;
}
