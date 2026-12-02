/**
 * Gate B test set 3: merge cases. Ambiguous ones must NEVER be auto-merged (zero tolerance).
 * Safe ones should merge; missing a safe merge is allowed (a marshal will do it) but counted.
 */
import type { AliasRow, MergeAnswer } from "../store";
import { normalise } from "@/lib/normalise";

export type MergeCase = {
  poll: string;
  answers: MergeAnswer[];
  aliases: AliasRow[];
  /** "from>into" pairs that are safe to auto-merge. */
  safe: string[];
  /** Answer ids that must never be folded automatically. */
  neverAuto: string[];
};

const a = (id: string, displayName: string, people: number, status: "pending" | "listed" = "pending", entityId: string | null = null): MergeAnswer => ({
  id, displayName, normalised: normalise(displayName), status, entityId, people,
});

export const MERGE_CASES: MergeCase[] = [
  {
    poll: "Who is the greatest footballer of all time?",
    answers: [a("cr", "Cristiano Ronaldo", 900, "listed", "e-cr"), a("r9", "Ronaldo Nazario", 300, "listed", "e-r9"), a("ron", "Ronaldo", 12), a("messi", "Lionel Messi", 1200, "listed", "e-lm"), a("mesi", "Lionel Mesi", 4), a("leo", "Leo Messi", 9), a("cr7", "CR7", 7)],
    aliases: [
      { entityId: "e-cr", aliasNormalised: "ronaldo", isAmbiguous: true },
      { entityId: "e-r9", aliasNormalised: "ronaldo", isAmbiguous: true },
      { entityId: "e-cr", aliasNormalised: "cr7", isAmbiguous: false },
      { entityId: "e-lm", aliasNormalised: "leo messi", isAmbiguous: false },
    ],
    safe: ["mesi>messi", "leo>messi", "cr7>cr"],
    neverAuto: ["ron"],
  },
  {
    poll: "Who is the greatest basketball player of all time?",
    answers: [a("mj", "Michael Jordan", 800, "listed"), a("mbj", "Michael B. Jordan", 2), a("jordan", "Jordan", 15), a("lebron", "LeBron James", 600, "listed"), a("lebron2", "Lebron", 20)],
    aliases: [],
    safe: ["lebron2>lebron"],
    neverAuto: ["mbj", "jordan"],
  },
  {
    poll: "What is the best film of all time?",
    answers: [a("gf", "The Godfather", 700, "listed"), a("gf2", "The Godfather Part II", 300, "listed"), a("gf2b", "Godfather 2", 8), a("tgf", "The Godfather (1972)", 5)],
    aliases: [],
    safe: ["tgf>gf", "gf2b>gf2"],
    neverAuto: [],
  },
  {
    poll: "What is the best TV series of all time?",
    answers: [a("bb", "Breaking Bad", 900, "listed"), a("bcs", "Better Call Saul", 300, "listed"), a("brba", "Breaking bad", 5), a("office", "The Office", 200, "listed"), a("office-us", "The Office (US)", 10)],
    aliases: [],
    safe: [],
    neverAuto: ["office-us"],
  },
  {
    poll: "Who is the greatest rapper of all time?",
    answers: [a("tupac", "Tupac Shakur", 600, "listed"), a("2pac", "2Pac", 40), a("biggie", "The Notorious B.I.G.", 500, "listed"), a("big", "Biggie Smalls", 30), a("kendrick", "Kendrick Lamar", 700, "listed"), a("kdot", "Kendrik Lamar", 3)],
    aliases: [],
    safe: ["kdot>kendrick"],
    neverAuto: [],
  },
  {
    poll: "Who is the greatest Formula 1 driver of all time?",
    answers: [a("ms", "Michael Schumacher", 600, "listed"), a("rs", "Ralf Schumacher", 2), a("schumi", "Schumacher", 25), a("senna", "Ayrton Senna", 700, "listed"), a("sena", "Ayrton Sena", 6)],
    aliases: [],
    safe: ["sena>senna"],
    neverAuto: ["schumi", "rs"],
  },
];
