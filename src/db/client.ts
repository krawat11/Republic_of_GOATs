import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { serverEnv } from "@/lib/env";
import * as schema from "./schema";
import * as relations from "./relations";

/**
 * Typed database access for the engine and the Clerk. Connects as the database owner through
 * Supabase's transaction pooler (DATABASE_URL), so it bypasses RLS: only server code that has
 * already checked the actor may use it. Use db.transaction() for every vote/switch/second.
 */
let client: ReturnType<typeof postgres> | undefined;

/**
 * `next build` prerenders every page at once, so it fires hundreds of queries together. Through the
 * transaction pooler (port 6543) that pile-up stalled until Next's 50-second limit failed the build.
 * During the build only, talk to the same pooler in session mode (port 5432), which gives each
 * connection its own database session, and open more connections so queries don't queue.
 */
const isBuild = process.env.NEXT_PHASE === "phase-production-build";

function connectionUrl() {
  const url = serverEnv("DATABASE_URL");
  return isBuild ? url.replace(/(pooler\.supabase\.com):6543\//, "$1:5432/") : url;
}

export function getDb() {
  client ??= postgres(connectionUrl(), { prepare: false, max: isBuild ? 10 : 5 });
  return drizzle(client, { schema: { ...schema, ...relations } });
}

export type Db = ReturnType<typeof getDb>;
export { schema };
