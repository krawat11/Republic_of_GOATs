/**
 * Throwaway databases for the engine's tests.
 *
 * Set ENGINE_TEST_DATABASE_URL to a Postgres 16 server you can create databases on, with the
 * pg_trgm, unaccent, citext and vector extensions available, e.g.
 *   ENGINE_TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54322/postgres  (supabase start)
 * Without it the database tests are skipped and only the pure rule tests run.
 *
 * The first call builds a template database from supabase-shim.sql + every migration; each test
 * file then gets its own copy, so files can run in parallel.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import type { Clerk } from "@/contracts/clerk";
import type { GoatsEventName } from "@/contracts/events";
import * as schema from "@/db/schema";
import { createEngine, type GoatsEngine } from "../engine";
import type { Emit } from "../deps";
import { DEFAULT_SETTINGS, type Settings } from "../settings";
import { one, type Executor } from "../sql";

export const TEST_DB_URL = process.env.ENGINE_TEST_DATABASE_URL;
export const hasTestDb = Boolean(TEST_DB_URL);

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const TEMPLATE = "goats_engine_template";

function urlFor(database: string): string {
  const url = new URL(TEST_DB_URL as string);
  url.pathname = `/${database}`;
  return url.toString();
}

/** Test files run in parallel workers: one builds the template while the others wait. */
async function buildTemplate(admin: postgres.Sql): Promise<void> {
  await admin`select pg_advisory_lock(424242)`;
  try {
    await buildTemplateLocked(admin);
  } finally {
    await admin`select pg_advisory_unlock(424242)`;
  }
}

async function buildTemplateLocked(admin: postgres.Sql): Promise<void> {
  const migrations = readdirSync(path.join(root, "supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const fingerprint = migrations.join(",") + readFileSync(path.join(here, "supabase-shim.sql"), "utf8").length;
  const existing = await admin`select d.datname, s.description from pg_database d
    left join pg_shdescription s on s.objoid = d.oid where d.datname = ${TEMPLATE}`;
  if (existing.length > 0 && existing[0].description === fingerprint) return;
  if (existing.length > 0) await admin.unsafe(`drop database ${TEMPLATE} with (force)`);
  await admin.unsafe(`create database ${TEMPLATE}`);
  const db = postgres(urlFor(TEMPLATE), { max: 1, onnotice: () => {} });
  try {
    await db.unsafe(readFileSync(path.join(here, "supabase-shim.sql"), "utf8"));
    for (const file of migrations) {
      await db.unsafe(readFileSync(path.join(root, "supabase/migrations", file), "utf8"));
    }
  } finally {
    await db.end();
  }
  await admin.unsafe(`comment on database ${TEMPLATE} is '${fingerprint}'`);
}

let templateReady: Promise<void> | undefined;

export type TestClock = { now: Date; advance(ms: number): void; set(iso: string): void };

export type TestDb = {
  db: Executor;
  engine: GoatsEngine;
  clock: TestClock;
  events: { name: GoatsEventName; data: unknown }[];
  moderation: { block: Set<string> };
  settings: Settings;
  close(): Promise<void>;
  /** A signed-up voter. `daysOld` sets created_at; `verified` sets email_verified_at. */
  user(options?: { daysOld?: number; verified?: boolean; name?: string }): Promise<string>;
  /** A live poll in Football unless told otherwise. Returns its id and slug. */
  poll(options?: { question?: string; categorySlug?: string; slug?: string }): Promise<{ id: string; slug: string }>;
  entity(name: string, aliases: { alias: string; ambiguous?: boolean }[], categorySlug?: string): Promise<string>;
};

export async function createTestDb(name: string, overrides: Partial<Settings> = {}): Promise<TestDb> {
  if (!TEST_DB_URL) throw new Error("ENGINE_TEST_DATABASE_URL is not set");
  const admin = postgres(TEST_DB_URL, { max: 1, onnotice: () => {} });
  templateReady ??= buildTemplate(admin);
  await templateReady;
  const database = `goats_engine_${name}_${process.pid}`.replace(/[^a-z0-9_]/g, "_").slice(0, 60);
  await admin.unsafe(`drop database if exists ${database} with (force)`);
  await admin.unsafe(`create database ${database} template ${TEMPLATE}`);

  const client = postgres(urlFor(database), { max: 4, onnotice: () => {} });
  const db = drizzle(client, { schema }) as unknown as Executor;

  const clock: TestClock = {
    now: new Date("2026-12-01T12:00:00.000Z"),
    advance(ms) {
      this.now = new Date(this.now.getTime() + ms);
    },
    set(iso) {
      this.now = new Date(iso);
    },
  };
  const events: TestDb["events"] = [];
  const moderation = { block: new Set<string>() };
  const clerk: Pick<Clerk, "moderate" | "reviewQuestion"> = {
    async moderate(text) {
      const blocked = [...moderation.block].some((w) => text.toLowerCase().includes(w));
      return { aiRunId: crypto.randomUUID(), fallback: false, decision: blocked ? "block" : "allow", reason: blocked ? "blocked word" : "", labels: [] };
    },
    async reviewQuestion(input) {
      return {
        aiRunId: crypto.randomUUID(),
        fallback: false,
        verdict: input.question.toLowerCase().includes("review me") ? "review" : "approve",
        question: input.question,
        categorySlug: input.categorySlug,
        subtopicSlug: input.subtopicSlug ?? null,
        duplicateOf: null,
        reason: "ok",
      };
    },
  };
  const emit: Emit = async (eventName, data) => {
    events.push({ name: eventName, data });
  };
  const settings: Settings = { ...DEFAULT_SETTINGS, ...overrides };
  const engine = createEngine({ db, clerk, emit, now: () => clock.now, settings });

  let userCount = 0;
  return {
    db,
    engine,
    clock,
    events,
    moderation,
    settings,
    async close() {
      await client.end();
      await admin.unsafe(`drop database if exists ${database} with (force)`);
      await admin.end();
    },
    async user(options = {}) {
      userCount++;
      const daysOld = options.daysOld ?? 10;
      const createdAt = new Date(clock.now.getTime() - daysOld * 86_400_000).toISOString();
      const verified = options.verified ?? true;
      const row = await one<{ id: string }>(
        db,
        sql`insert into auth.users (email, raw_user_meta_data, email_confirmed_at, created_at)
            values (${`voter${userCount}@example.test`}, ${JSON.stringify({ name: options.name ?? `voter ${userCount}` })}::jsonb,
                    ${verified ? createdAt : null}, ${createdAt})
            returning id`,
      );
      if (!row) throw new Error("user insert failed");
      await db.execute(sql`update public.users set created_at = ${createdAt} where id = ${row.id}`);
      return row.id;
    },
    async poll(options = {}) {
      const question = options.question ?? `Who is the greatest footballer of all time? ${Math.random().toString(36).slice(2, 7)}`;
      const slug = options.slug ?? `poll-${Math.random().toString(36).slice(2, 10)}`;
      const row = await one<{ id: string }>(
        db,
        sql`insert into public.polls (slug, question, category_id, status, is_house, published_at)
            select ${slug}, ${question}, c.id, 'live', true, ${clock.now.toISOString()}
            from public.categories c where c.slug = ${options.categorySlug ?? "football"}
            returning id`,
      );
      if (!row) throw new Error("poll insert failed");
      return { id: row.id, slug };
    },
    async entity(entityName, aliases, categorySlug = "football") {
      const row = await one<{ id: string }>(
        db,
        sql`insert into public.entities (canonical_name, normalised, category_id)
            select ${entityName}, public.normalise(${entityName}), id from public.categories where slug = ${categorySlug}
            returning id`,
      );
      if (!row) throw new Error("entity insert failed");
      for (const a of aliases) {
        await db.execute(
          sql`insert into public.entity_aliases (entity_id, category_id, alias_normalised, is_ambiguous)
              select ${row.id}, id, public.normalise(${a.alias}), ${a.ambiguous ?? false}
              from public.categories where slug = ${categorySlug}`,
        );
      }
      return row.id;
    },
  };
}
