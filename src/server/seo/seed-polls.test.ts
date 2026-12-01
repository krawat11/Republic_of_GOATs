import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixtures } from "@fixtures";
import { Slug } from "@/contracts/domain";
import { seedPolls, slugFromQuestion, templatePatterns, matchTemplate } from "../../../content/seed-polls";
import { buildSeedSql } from "../../../content/seed-sql";

const root = join(__dirname, "../../..");
const referenceSql = readdirSync(join(root, "supabase/migrations"))
  .filter((f) => f.endsWith("_reference_data.sql"))
  .map((f) => readFileSync(join(root, "supabase/migrations", f), "utf8"))
  .join("\n");

/** ('football', 'players', 'Players', 1) -> "football/players" */
const subtopics = new Set(
  [...referenceSql.matchAll(/\('([a-z0-9-]+)', '([a-z0-9-]+)', '[^']+', \d+\)/g)].map((m) => `${m[1]}/${m[2]}`),
);
const categories = fixtures.navigation.flatMap((g) => g.categories.map((c) => c.slug));

describe("seed polls", () => {
  it("has 160 polls, 8 in each of the 20 launch categories, 3 of them landmarks", () => {
    expect(categories).toHaveLength(20);
    expect(seedPolls).toHaveLength(160);
    for (const c of categories) {
      const mine = seedPolls.filter((p) => p.category === c);
      expect(mine, c).toHaveLength(8);
      expect(mine.filter((p) => p.tier === "star"), c).toHaveLength(3);
    }
  });

  it("uses real subtopics and secondary categories", () => {
    expect(subtopics.size).toBeGreaterThan(60);
    for (const p of seedPolls) {
      expect(subtopics.has(`${p.category}/${p.subtopic}`), `${p.slug}: ${p.subtopic}`).toBe(true);
      if (p.secondaryCategory) {
        expect(categories).toContain(p.secondaryCategory);
        expect(p.secondaryCategory).not.toBe(p.category);
      }
    }
  });

  it("has unique, valid slugs and questions the schema accepts", () => {
    expect(new Set(seedPolls.map((p) => p.slug)).size).toBe(seedPolls.length);
    for (const p of seedPolls) {
      expect(Slug.safeParse(p.slug).success, p.slug).toBe(true);
      expect(p.question.length).toBeGreaterThanOrEqual(8);
      expect(p.question.length).toBeLessThanOrEqual(160);
      expect(p.question.endsWith("?")).toBe(true);
    }
  });

  it("keeps the slugs the fixtures already use", () => {
    expect(slugFromQuestion("Who is the greatest footballer of all time?")).toBe("greatest-footballer-of-all-time");
    expect(slugFromQuestion("Who is the greatest men's tennis player of all time?")).toBe(
      "greatest-mens-tennis-player-of-all-time",
    );
    const fixturePaths = new Set(
      [...fixtures.landing.trending, ...fixtures.categoryFootball.stars].map((c) => c.path),
    );
    const seedPaths = new Set(seedPolls.map((p) => `/${p.category}/${p.slug}`));
    for (const path of fixturePaths) expect(seedPaths.has(path), path).toBe(true);
  });

  it("fills its template exactly when it has one", () => {
    for (const p of seedPolls.filter((x) => x.templateKey)) {
      let filled = templatePatterns[p.templateKey!];
      p.slotValues.forEach((v, i) => (filled = filled.replace(`{${i}}`, v)));
      expect(filled).toBe(p.question);
    }
    expect(matchTemplate("What is the best rap verse of the 2010s?")).toEqual({
      key: "best-of-the-era",
      slots: ["rap verse", "2010s"],
    });
    // The template bank in this file matches the migration's.
    for (const [key, pattern] of Object.entries(templatePatterns)) {
      expect(referenceSql).toContain(`('${key}', '${pattern}'`);
    }
  });

  it("never calls people citizens", () => {
    expect(JSON.stringify(seedPolls).toLowerCase()).not.toContain("citizen");
  });

  it("matches the committed SQL (UPDATE_SEED_SQL=1 to regenerate)", () => {
    const path = join(root, "content/seed-polls.sql");
    const sql = buildSeedSql();
    if (process.env.UPDATE_SEED_SQL || !existsSync(path)) writeFileSync(path, sql);
    expect(readFileSync(path, "utf8")).toBe(sql);
  });
});
