/**
 * Turns content/seed-polls.ts into content/seed-polls.sql. Owner: Discovery.
 *
 * The SQL is idempotent (on conflict do nothing) and looks up categories, subtopics and
 * templates by slug/key, so it runs on any environment after the reference-data migration:
 *
 *   psql "$DATABASE_URL" -f content/seed-polls.sql
 *
 * Regenerate after editing seed-polls.ts:  UPDATE_SEED_SQL=1 npx vitest run seed-polls
 * (the test fails if the committed SQL has drifted from the TS source).
 */
import { seedPolls, type SeedPoll } from "./seed-polls";

const q = (s: string | null) => (s === null ? "null" : `'${s.replace(/'/g, "''")}'`);
const arr = (xs: string[]) => (xs.length ? `array[${xs.map(q).join(", ")}]::text[]` : `'{}'::text[]`);

function row(p: SeedPoll): string {
  return `  (${[q(p.slug), q(p.question), q(p.category), q(p.subtopic), q(p.secondaryCategory), q(p.tier), q(p.templateKey), arr(p.slotValues)].join(", ")})`;
}

export function buildSeedSql(polls: SeedPoll[] = seedPolls): string {
  return `-- Republic of GOATs: the ${polls.length} launch polls. GENERATED from content/seed-polls.ts; do not edit.
-- Run after the migrations: psql "$DATABASE_URL" -f content/seed-polls.sql
-- House polls (no author), live now, landmark polls marked as stars from today. Safe to re-run.

insert into public.polls
  (slug, question, category_id, subtopic_id, secondary_category_id, tier, template_id, slot_values,
   is_house, status, published_at, star_since)
select
  s.slug, s.question, c.id, st.id, c2.id, s.tier::public.poll_tier, t.id, s.slot_values,
  true, 'live', now(), case when s.tier = 'star' then now() end
from (values
${polls.map(row).join(",\n")}
) as s (slug, question, category_slug, subtopic_slug, secondary_slug, tier, template_key, slot_values)
join public.categories c on c.slug = s.category_slug
left join public.subtopics st on st.category_id = c.id and st.slug = s.subtopic_slug
left join public.categories c2 on c2.slug = s.secondary_slug
left join public.templates t on t.key = s.template_key
on conflict (slug) do nothing;
`;
}
