/**
 * The 160 launch polls: 8 per category across the 20 launch categories, 3 landmark ("star")
 * polls and 5 local ("niche") polls each. Owner: Discovery.
 *
 * Rows are [subtopic, tier, question, secondary category?]. Slugs and template keys are derived,
 * never typed by hand, so they can't drift from the question. Slugs never change once live; to
 * rename a live poll, add a slug redirect instead of editing the question here.
 *
 * Checked by src/server/seo/seed-polls.test.ts (counts, subtopics, templates, lengths, unique
 * slugs) and turned into SQL by `node --experimental-strip-types content/build-seed-sql.ts`.
 */

export type SeedRow = [subtopic: string, tier: "s" | "n", question: string, secondary?: string];

export const seedRows: Record<string, SeedRow[]> = {
  football: [
    ["players", "s", "Who is the greatest footballer of all time?"],
    ["clubs-and-stadiums", "s", "What is the greatest football club of all time?"],
    ["clubs-and-stadiums", "s", "What is the greatest World Cup team of all time?"],
    ["positions", "n", "Who is the greatest goalkeeper of all time?"],
    ["positions", "n", "Who is the greatest centre-back of all time?"],
    ["kits-and-design", "n", "What is the best football kit design of all time?"],
    ["managers-and-officials", "n", "Who is the greatest football manager of all time?"],
    ["moments", "n", "What is the greatest moment in football history?"],
  ],
  basketball: [
    ["players", "s", "Who is the greatest basketball player of all time?"],
    ["teams", "s", "What is the greatest basketball team of all time?"],
    ["moments", "s", "What is the greatest NBA Finals series of all time?"],
    ["positions", "n", "Who is the greatest point guard of all time?"],
    ["moments", "n", "What is the best dunk contest performance of all time?"],
    ["coaches", "n", "Who is the greatest basketball coach of all time?"],
    ["players", "n", "Who is the greatest basketball player from Europe?"],
    ["players", "n", "Who is the greatest shooter in basketball history?"],
  ],
  tennis: [
    ["players", "s", "Who is the greatest men's tennis player of all time?"],
    ["players", "s", "Who is the greatest women's tennis player of all time?"],
    ["matches-and-rivalries", "s", "What is the greatest tennis rivalry of all time?"],
    ["shots", "n", "What is the best backhand in tennis history?"],
    ["matches-and-rivalries", "n", "What is the greatest Grand Slam final of all time?"],
    ["shots", "n", "Who has the best serve in tennis history?"],
    ["players", "n", "Who is the greatest doubles player of all time?"],
    ["matches-and-rivalries", "n", "What is the greatest Wimbledon match of all time?"],
  ],
  motorsport: [
    ["drivers", "s", "Who is the greatest F1 driver of all time?"],
    ["circuits", "s", "What is the greatest racing circuit in the world?"],
    ["cars-and-teams", "s", "What is the best F1 car of all time?"],
    ["moments", "n", "What is the greatest overtake in motorsport history?"],
    ["cars-and-teams", "n", "Who is the best F1 team principal of all time?"],
    ["drivers", "n", "Who is the greatest rally driver of all time?"],
    ["drivers", "n", "Who is the greatest MotoGP rider of all time?"],
    ["moments", "n", "What is the greatest F1 season of all time?"],
  ],
  "combat-sports": [
    ["boxing", "s", "Who is the greatest boxer of all time?"],
    ["mma", "s", "Who is the greatest MMA fighter of all time?"],
    ["fights", "s", "What is the greatest fight of all time?"],
    ["fights", "n", "What is the greatest knockout of all time?"],
    ["fights", "n", "What is the best trilogy in combat sports?"],
    ["boxing", "n", "Who is the greatest heavyweight boxer of all time?"],
    ["boxing", "n", "Who is the greatest female boxer of all time?"],
    ["mma", "n", "Who is the greatest women's MMA fighter of all time?"],
  ],
  "hip-hop": [
    ["artists", "s", "Who is the greatest rapper of all time?"],
    ["albums", "s", "What is the greatest hip-hop album of all time?"],
    ["songs-and-verses", "s", "What is the greatest hip-hop song of all time?"],
    ["producers", "n", "Who is the best hip-hop producer of all time?"],
    ["songs-and-verses", "n", "What is the best diss track of all time?"],
    ["songs-and-verses", "n", "What is the best rap verse of the 2010s?"],
    ["artists", "n", "Who is the greatest rapper from the UK?"],
    ["albums", "n", "What is the most underrated hip-hop album?"],
  ],
  rock: [
    ["bands", "s", "What is the greatest rock band of all time?"],
    ["musicians", "s", "Who is the greatest guitarist of all time?"],
    ["albums", "s", "What is the greatest rock album of all time?"],
    ["musicians", "n", "Who is the greatest drummer of all time?"],
    ["albums", "n", "What is the best live album of all time?"],
    ["musicians", "n", "Who is the best rock frontman or frontwoman of all time?"],
    ["musicians", "n", "Who is the greatest bassist of all time?"],
    ["bands", "n", "What is the most overrated rock band?"],
  ],
  pop: [
    ["artists", "s", "Who is the greatest pop star of all time?"],
    ["songs", "s", "What is the greatest pop song of all time?"],
    ["songs", "s", "What is the best pop album of all time?"],
    ["videos", "n", "What is the best music video of all time?"],
    ["songs", "n", "What is the best breakup song of all time?"],
    ["artists", "n", "What is the greatest boy band or girl group of all time?"],
    ["songs", "n", "What is the best pop song of the 1980s?"],
    ["artists", "n", "Who is the greatest K-pop artist of all time?"],
  ],
  movies: [
    ["films", "s", "What is the greatest film of all time?"],
    ["people", "s", "Who is the greatest film director of all time?"],
    ["people", "s", "Who is the greatest actor of all time?"],
    ["characters", "n", "Who is the best film villain of all time?"],
    ["craft", "n", "What is the best film score of all time?"],
    ["films", "n", "What is the best sci-fi film of all time?"],
    ["films", "n", "What is the best horror film of all time?"],
    ["films", "n", "What is the most overrated film?"],
  ],
  "tv-series": [
    ["series", "s", "What is the greatest TV series of all time?"],
    ["characters", "s", "Who is the greatest TV character of all time?"],
    ["series", "s", "What is the best sitcom of all time?"],
    ["moments", "n", "What is the best series finale of all time?"],
    ["series", "n", "What is the best TV opening credits sequence of all time?"],
    ["series", "n", "What is the best crime drama of all time?"],
    ["series", "n", "What is the best documentary series of all time?"],
    ["moments", "n", "What is the greatest TV episode of all time?"],
  ],
  "animation-and-anime": [
    ["films", "s", "What is the greatest animated film of all time?"],
    ["anime", "s", "What is the greatest anime series of all time?"],
    ["characters", "s", "Who is the greatest animated character of all time?"],
    ["films", "n", "What is the best Studio Ghibli film?"],
    ["characters", "n", "Who is the best animated villain of all time?"],
    ["anime", "n", "What is the best anime opening of all time?"],
    ["films", "n", "What is the most underrated Pixar film?"],
    ["anime", "n", "What is the best anime film of all time?"],
  ],
  "video-games": [
    ["games", "s", "What is the greatest video game of all time?"],
    ["hardware", "s", "What is the greatest games console of all time?"],
    ["games", "s", "What is the best video game series of all time?"],
    ["design", "n", "What is the best boss fight of all time?"],
    ["design", "n", "What is the best video game soundtrack of all time?"],
    ["games", "n", "What is the best open-world game of all time?"],
    ["games", "n", "What is the best multiplayer game of all time?"],
    ["games", "n", "What is the best indie game of all time?"],
  ],
  food: [
    ["dishes", "s", "What is the greatest dish in the world?"],
    ["cuisines", "s", "What is the best cuisine in the world?"],
    ["dishes", "s", "What is the best breakfast in the world?"],
    ["street-food", "n", "Which city has the best street food?", "cities-and-travel"],
    ["dishes", "n", "What is the best pizza topping?"],
    ["dishes", "n", "What is the best dessert in the world?"],
    ["dishes", "n", "What is the best sandwich in the world?"],
    ["cuisines", "n", "What is the most underrated cuisine?"],
  ],
  "cities-and-travel": [
    ["cities", "s", "What is the best city in the world to live in?"],
    ["cities", "s", "What is the best city in the world to visit?"],
    ["nature", "s", "What is the most beautiful country in the world?"],
    ["transport", "n", "Which city has the best metro system?"],
    ["nature", "n", "What is the best beach in the world?"],
    ["cities", "n", "Which city has the best skyline?", "architecture"],
    ["cities", "n", "What is the most overrated tourist city?"],
    ["transport", "n", "What is the greatest train journey in the world?"],
  ],
  architecture: [
    ["buildings", "s", "What is the greatest building of all time?"],
    ["architects", "s", "Who is the greatest architect of all time?"],
    ["buildings", "s", "What is the best building of the 21st century?"],
    ["structures", "n", "What is the best bridge in the world?"],
    ["structures", "n", "What is the best stadium design in the world?", "football"],
    ["buildings", "n", "What is the best brutalist building in the world?"],
    ["buildings", "n", "What is the greatest religious building in the world?"],
    ["buildings", "n", "What is the best skyscraper in the world?"],
  ],
  books: [
    ["novels", "s", "What is the greatest novel of all time?"],
    ["writers", "s", "Who is the greatest writer of all time?"],
    ["writers", "s", "Who is the greatest poet of all time?"],
    ["series", "n", "What is the best fantasy series of all time?"],
    ["novels", "n", "What is the best opening line of a novel?"],
    ["adaptations", "n", "What is the best book-to-film adaptation?", "movies"],
    ["writers", "n", "Who is the greatest children's author of all time?"],
    ["novels", "n", "What is the best science fiction novel of all time?"],
  ],
  history: [
    ["people", "s", "Who is the most influential person in history?"],
    ["empires-and-states", "s", "What is the greatest empire in history?"],
    ["events", "s", "What is the most important event in history?"],
    ["people", "n", "Who is the greatest military commander in history?"],
    ["events", "n", "What is the greatest speech in history?"],
    ["events", "n", "What is the most important year in history?"],
    ["people", "n", "Who is the most influential person of the 20th century?"],
    ["people", "n", "Who is the greatest explorer in history?"],
  ],
  science: [
    ["scientists", "s", "Who is the greatest scientist of all time?"],
    ["discoveries", "s", "What is the most important scientific discovery of all time?"],
    ["scientists", "s", "Who is the greatest mathematician of all time?"],
    ["scientists", "n", "Who is the most underrated scientist in history?"],
    ["communicators", "n", "Who is the best science communicator of all time?"],
    ["scientists", "n", "Who is the most influential scientist of the 20th century?"],
    ["discoveries", "n", "What is the most important medical breakthrough in history?"],
    ["scientists", "n", "Who is the greatest physicist of all time?"],
  ],
  tech: [
    ["inventions", "s", "What is the most important invention of all time?"],
    ["products", "s", "What is the greatest tech product of all time?"],
    ["founders", "s", "Who is the greatest tech founder of all time?"],
    ["products", "n", "What is the best phone ever made?"],
    ["software", "n", "What is the best programming language for beginners?"],
    ["software", "n", "What is the best programming language of all time?"],
    ["products", "n", "What is the most overrated tech product?"],
    ["inventions", "n", "What is the most important invention of the 20th century?"],
  ],
  "philosophy-and-ideas": [
    ["philosophers", "s", "Who is the greatest philosopher of all time?"],
    ["ideas", "s", "What is the most important idea in history?"],
    ["advice", "s", "What is the best piece of life advice?"],
    ["philosophers", "n", "Who is the most underrated philosopher in history?"],
    ["advice", "n", "What is the best productivity method?"],
    ["philosophers", "n", "Who is the greatest philosopher of the 20th century?"],
    ["ideas", "n", "What is the greatest thought experiment of all time?"],
    ["advice", "n", "What is the best book on how to live?", "books"],
  ],
};

/** Template patterns, the same 11 as the reference-data migration. */
export const templatePatterns: Record<string, string> = {
  "greatest-of-all-time": "Who is the greatest {0} of all time?",
  "greatest-from": "Who is the greatest {0} from {1}?",
  "best-of-all-time": "What is the best {0} of all time?",
  "best-of-the-era": "What is the best {0} of the {1}?",
  "best-in-place": "What is the best {0} in {1}?",
  "which-has-best": "Which {0} has the best {1}?",
  "best-for": "What is the best {0} for {1}?",
  "greatest-by": "What is the greatest {0} by {1}?",
  "most-influential": "Who is the most influential {0} of the {1}?",
  "most-underrated": "What is the most underrated {0}?",
  "most-overrated": "What is the most overrated {0}?",
};

export type SeedPoll = {
  slug: string;
  question: string;
  category: string;
  subtopic: string;
  secondaryCategory: string | null;
  tier: "star" | "niche";
  templateKey: string | null;
  slotValues: string[];
};

/** "Who is the greatest men's tennis player of all time?" -> "greatest-mens-tennis-player-of-all-time" */
export function slugFromQuestion(question: string): string {
  return question
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/^(who|what) (is|was|has) the /, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The first template whose pattern produces exactly this question, with its slot values. */
export function matchTemplate(question: string): { key: string; slots: string[] } | null {
  for (const [key, pattern] of Object.entries(templatePatterns)) {
    const re = new RegExp("^" + escapeRe(pattern).replace(/\\\{\d\\\}/g, "(.{2,40}?)") + "$");
    const m = question.match(re);
    if (m) return { key, slots: m.slice(1) };
  }
  return null;
}

export const seedPolls: SeedPoll[] = Object.entries(seedRows).flatMap(([category, rows]) =>
  rows.map(([subtopic, tier, question, secondary]) => {
    const template = matchTemplate(question);
    return {
      slug: slugFromQuestion(question),
      question,
      category,
      subtopic,
      secondaryCategory: secondary ?? null,
      tier: tier === "s" ? "star" : "niche",
      templateKey: template?.key ?? null,
      slotValues: template?.slots ?? [],
    } satisfies SeedPoll;
  }),
);
