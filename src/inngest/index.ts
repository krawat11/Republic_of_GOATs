/**
 * Everything the /api/inngest route serves. The Lead adds the route:
 *
 *   import { serve } from "inngest/next";
 *   import { inngest, functions } from "@/inngest";
 *   export const { GET, POST, PUT } = serve({ client: inngest, functions });
 *
 * Engine jobs come from the engine stream. Until the Lead exports them from src/server, any
 * job that needs them fails loudly (Inngest retries, then shows the error) instead of silently
 * skipping work.
 */
import "server-only";
import type { EngineJobs } from "@/contracts/engine";
import { getClerk } from "@/server/clerk";
import { createFunctions } from "./functions";

export { inngest, sendEvent } from "./client";

const jobsNotWired: EngineJobs = new Proxy({} as EngineJobs, {
  get(_target, prop) {
    if (prop === "then") return undefined;
    return () => {
      throw new Error(`EngineJobs.${String(prop)} is not wired yet: export engineJobs from src/server (Lead).`);
    };
  },
});

export const functions = createFunctions({ clerk: getClerk, jobs: () => jobsNotWired });
