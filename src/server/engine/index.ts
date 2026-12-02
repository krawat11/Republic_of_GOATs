/**
 * Engine stream owns this folder (src/server/engine/). Implement the Engine interface from
 * src/contracts/engine.ts here, with the rules in the plan's "Voting power", "Answers" and
 * "How a tally updates" sections. Use `db` from src/db/client.ts (service-role connection).
 *
 * Placeholder until the Engine stream starts: every call throws, so nothing can accidentally
 * run on it while GOATS_DATA is "fixtures".
 */
import "server-only";
import type { Engine } from "@/contracts/engine";

export const realEngine: Engine = new Proxy({} as Engine, {
  get(_target, prop) {
    if (prop === "then") return undefined;
    return () => {
      throw new Error(`engine.${String(prop)} is not built yet. Set GOATS_DATA=fixtures (the default).`);
    };
  },
});
