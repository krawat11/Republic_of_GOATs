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

export function getDb() {
  client ??= postgres(serverEnv("DATABASE_URL"), { prepare: false, max: 5 });
  return drizzle(client, { schema: { ...schema, ...relations } });
}

export type Db = ReturnType<typeof getDb>;
export { schema };
