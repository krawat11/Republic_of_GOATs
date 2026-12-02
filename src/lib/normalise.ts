/**
 * Answer normalising. MUST match public.normalise() in
 * supabase/migrations/20261201000200_core_schema.sql (both are tested on the same cases).
 *
 * lowercase, strip accents, punctuation to spaces, drop the word "the", collapse whitespace.
 * "Cristiano  Ronaldo!" -> "cristiano ronaldo", "The Beatles" -> "beatles", "Pelé" -> "pele"
 */
export function normalise(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/(^| )the( |$)/g, " ")
    .replace(/ +/g, " ")
    .trim();
}
