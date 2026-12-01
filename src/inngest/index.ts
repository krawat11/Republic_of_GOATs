/**
 * Everything the /api/inngest route serves. The Lead adds the route:
 *
 *   import { serve } from "inngest/next";
 *   import { inngest, functions } from "@/inngest";
 *   export const { GET, POST, PUT } = serve({ client: inngest, functions });
 *
 * Engine jobs come from `engineJobs` in src/server. Until the engine ships them, a job that
 * needs them fails loudly (Inngest retries, then shows the error) instead of skipping work.
 */
import "server-only";
import { engineJobs } from "@/server";
import { getClerk } from "@/server/clerk";
import { createFunctions } from "./functions";

export { inngest, sendEvent } from "./client";

export const functions = createFunctions({ clerk: getClerk, jobs: () => engineJobs });
