/**
 * Engine stream owns this folder (src/server/engine/). The real Engine and EngineJobs, over the
 * Supabase database. Pages get it through src/server/index.ts once GOATS_DATA=live.
 *
 * Built lazily so importing this file never opens a connection or reads DATABASE_URL.
 *
 * engine.voice() reads the launch settings synchronously (the contract makes it a plain function);
 * every other call reads app_settings, so a change in the admin panel applies on the next request.
 */
import "server-only";
import type { Engine, EngineJobs } from "@/contracts/engine";
import { getDb } from "@/db/client";
import { clerk } from "@/server/clerk";
import type { Emit } from "./deps";
import { createEngine, type GoatsEngine } from "./engine";
import type { Executor } from "./sql";

/**
 * Background events. Until the Clerk stream adds the Inngest client, events are logged and
 * dropped; every one of them is also covered by a nightly job, so nothing is lost for good.
 */
const emit: Emit = async (name, data) => {
  if (process.env.NODE_ENV !== "production") console.info(`[engine] event ${name}`, data);
};

let instance: GoatsEngine | undefined;
function get(): GoatsEngine {
  instance ??= createEngine({ db: getDb() as unknown as Executor, clerk, emit });
  return instance;
}

function lazy<T extends object>(): T {
  return new Proxy({} as T, {
    get(_target, prop) {
      if (prop === "then") return undefined;
      const target = get() as unknown as Record<string | symbol, unknown>;
      const value = target[prop];
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
}

export const realEngine: Engine = lazy<Engine>();
export const realEngineJobs: EngineJobs = lazy<EngineJobs>();
export { createEngine } from "./engine";
