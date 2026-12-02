/**
 * Clerk stream owns this folder (src/server/clerk/) and src/inngest/. Implement the Clerk
 * interface from src/contracts/clerk.ts here. Every call: 3-second limit, logged to ai_runs,
 * and on timeout / error / no budget the answer is "review" or "queue", never approve.
 */
import "server-only";
import type { Clerk } from "@/contracts/clerk";

export const clerk: Clerk = new Proxy({} as Clerk, {
  get(_target, prop) {
    if (prop === "then") return undefined;
    return () => {
      throw new Error(`clerk.${String(prop)} is not built yet.`);
    };
  },
});
